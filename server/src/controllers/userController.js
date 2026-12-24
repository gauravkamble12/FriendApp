const User = require('../models/User');
const Post = require('../models/Post');
const FollowEvent = require('../models/FollowEvent');
const { persistUploadedFile, removeUploadedMedia } = require('../config/upload');
const { createAndEmitNotification } = require('../utils/notifications');
const { getBlockedUserIds } = require('../utils/privacy');

const PUBLIC_USER_SELECT =
  'name username avatar coverImage bio location website verified emailVerified isPrivate pinnedPost followers following followRequests createdAt';

async function getProfile(req, res, next) {
  try {
    const user = await User.findOne({ username: req.params.username.toLowerCase() })
      .select(PUBLIC_USER_SELECT)
      .lean();

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const currentIdStr = req.user._id.toString();
    const isSelf = user._id.toString() === currentIdStr;
    const isBlockedByMe = (req.user.blockedUsers || []).some(
      (id) => id.toString() === user._id.toString()
    );
    const hasBlockedMe = Boolean(
      await User.exists({ _id: user._id, blockedUsers: req.user._id })
    );

    if (hasBlockedMe) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const postsCount = await Post.countDocuments({ author: user._id });
    const isFollowing = user.followers.some((id) => id.toString() === currentIdStr);
    const hasRequestedFollow = (user.followRequests || []).some(
      (id) => id.toString() === currentIdStr
    );
    const canViewContent = isSelf || !user.isPrivate || isFollowing;

    res.json({
      user: {
        ...user,
        followRequests: undefined,
        postsCount,
        followersCount: user.followers.length,
        followingCount: user.following.length,
        isFollowing,
        hasRequestedFollow,
        isBlocked: isBlockedByMe,
        canViewContent,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const { name, bio, location, website, isPrivate } = req.body;
    const user = await User.findById(req.user._id).select('+avatarPublicId +coverPublicId');

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    if (typeof isPrivate !== 'undefined') {
      user.isPrivate = isPrivate === true || isPrivate === 'true';
    }
    if (typeof name === 'string' && name.trim()) {
      user.name = name.trim().slice(0, 60);
    }
    if (typeof bio === 'string') {
      user.bio = bio.trim().slice(0, 200);
    }
    if (typeof location === 'string') {
      user.location = location.trim().slice(0, 80);
    }
    if (typeof website === 'string') {
      const cleaned = website.trim().slice(0, 120);
      if (cleaned && !/^https?:\/\//i.test(cleaned)) {
        user.website = `https://${cleaned}`;
      } else {
        user.website = cleaned;
      }
    }

    if (req.files?.avatar?.[0]) {
      await removeUploadedMedia({
        url: user.avatar,
        publicId: user.avatarPublicId,
        type: 'image',
      });
      const uploadedAvatar = await persistUploadedFile(
        req.files.avatar[0],
        'friendapp/avatars'
      );
      user.avatar = uploadedAvatar.url;
      user.avatarPublicId = uploadedAvatar.publicId;
    }
    if (req.files?.coverImage?.[0]) {
      await removeUploadedMedia({
        url: user.coverImage,
        publicId: user.coverPublicId,
        type: 'image',
      });
      const uploadedCover = await persistUploadedFile(
        req.files.coverImage[0],
        'friendapp/covers'
      );
      user.coverImage = uploadedCover.url;
      user.coverPublicId = uploadedCover.publicId;
    }

    await user.save();
    res.json({ user: user.toSafeObject() });
  } catch (err) {
    next(err);
  }
}

async function toggleFollow(req, res, next) {
  try {
    const targetId = req.params.id;
    const currentId = req.user._id;
    const currentIdStr = currentId.toString();

    if (targetId === currentIdStr) {
      return res.status(400).json({ message: 'You cannot follow yourself.' });
    }

    const blockedIds = await getBlockedUserIds(req.user);
    if (blockedIds.includes(targetId)) {
      return res.status(403).json({ message: 'Cannot follow this user.' });
    }

    const target = await User.findById(targetId);
    if (!target) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const alreadyFollowing = req.user.following.some((id) => id.toString() === targetId);
    const alreadyRequested = (target.followRequests || []).some(
      (id) => id.toString() === currentIdStr
    );

    if (alreadyFollowing) {
      await Promise.all([
        User.findByIdAndUpdate(currentId, { $pull: { following: target._id } }),
        User.findByIdAndUpdate(target._id, { $pull: { followers: currentId } }),
        FollowEvent.create({ user: target._id, actor: currentId, action: 'unfollowed' }),
      ]);
      return res.json({
        following: false,
        requested: false,
        followersCount: Math.max(0, target.followers.length - 1),
      });
    }

    if (alreadyRequested) {
      await User.findByIdAndUpdate(target._id, { $pull: { followRequests: currentId } });
      return res.json({
        following: false,
        requested: false,
        followersCount: target.followers.length,
      });
    }

    // If private account, create a follow request instead of direct follow
    if (target.isPrivate) {
      await User.findByIdAndUpdate(target._id, { $addToSet: { followRequests: currentId } });
      await createAndEmitNotification({
        recipient: target._id,
        sender: currentId,
        type: 'follow_request',
        text: 'requested to follow you',
      });
      return res.json({
        following: false,
        requested: true,
        followersCount: target.followers.length,
      });
    }

    await Promise.all([
      User.findByIdAndUpdate(currentId, { $addToSet: { following: target._id } }),
      User.findByIdAndUpdate(target._id, { $addToSet: { followers: currentId } }),
      FollowEvent.create({ user: target._id, actor: currentId, action: 'followed' }),
    ]);

    await createAndEmitNotification({
      recipient: target._id,
      sender: currentId,
      type: 'follow',
      text: 'started following you',
    });

    res.json({
      following: true,
      requested: false,
      followersCount: target.followers.length + 1,
    });
  } catch (err) {
    next(err);
  }
}

async function getFollowRequests(req, res, next) {
  try {
    const user = await User.findById(req.user._id)
      .populate('followRequests', 'name username avatar bio verified')
      .lean();
    res.json({ requests: user?.followRequests || [] });
  } catch (err) {
    next(err);
  }
}

async function acceptFollowRequest(req, res, next) {
  try {
    const requesterId = req.params.id;
    const isPending = (req.user.followRequests || []).some(
      (id) => id.toString() === requesterId
    );
    if (!isPending) {
      return res.status(404).json({ message: 'Follow request not found.' });
    }

    await Promise.all([
      User.findByIdAndUpdate(req.user._id, {
        $pull: { followRequests: requesterId },
        $addToSet: { followers: requesterId },
      }),
      User.findByIdAndUpdate(requesterId, {
        $addToSet: { following: req.user._id },
      }),
      FollowEvent.create({ user: req.user._id, actor: requesterId, action: 'followed' }),
    ]);

    await createAndEmitNotification({
      recipient: requesterId,
      sender: req.user._id,
      type: 'follow_accepted',
      text: 'accepted your follow request',
    });

    res.json({ message: 'Follow request accepted.' });
  } catch (err) {
    next(err);
  }
}

async function declineFollowRequest(req, res, next) {
  try {
    const requesterId = req.params.id;
    await User.findByIdAndUpdate(req.user._id, {
      $pull: { followRequests: requesterId },
    });
    res.json({ message: 'Follow request declined.' });
  } catch (err) {
    next(err);
  }
}

async function toggleBlockUser(req, res, next) {
  try {
    const targetId = req.params.id;
    const currentId = req.user._id;
    if (targetId === currentId.toString()) {
      return res.status(400).json({ message: 'You cannot block yourself.' });
    }

    const alreadyBlocked = (req.user.blockedUsers || []).some(
      (id) => id.toString() === targetId
    );

    if (alreadyBlocked) {
      await User.findByIdAndUpdate(currentId, { $pull: { blockedUsers: targetId } });
      return res.json({ blocked: false, message: 'User unblocked.' });
    }

    await Promise.all([
      User.findByIdAndUpdate(currentId, {
        $addToSet: { blockedUsers: targetId },
        $pull: { followers: targetId, following: targetId, followRequests: targetId },
      }),
      User.findByIdAndUpdate(targetId, {
        $pull: { followers: currentId, following: currentId, followRequests: currentId },
      }),
    ]);

    res.json({ blocked: true, message: 'User blocked.' });
  } catch (err) {
    next(err);
  }
}

async function getBlockedUsers(req, res, next) {
  try {
    const user = await User.findById(req.user._id)
      .populate('blockedUsers', 'name username avatar verified')
      .lean();
    res.json({ users: user?.blockedUsers || [] });
  } catch (err) {
    next(err);
  }
}

async function getSuggestions(req, res, next) {
  try {
    const limit = Math.min(Number(req.query.limit) || 12, 30);
    const filterType = String(req.query.filter || 'all').toLowerCase(); // all | mutual | follows_you | interests
    const currentId = req.user._id;
    const currentIdStr = currentId.toString();

    const blockedIds = await getBlockedUserIds(req.user);
    const myFollowing = (req.user.following || []).map((id) => id.toString());
    const myFollowers = (req.user.followers || []).map((id) => id.toString());
    const dismissedIds = (req.user.dismissedSuggestions || []).map((id) => id.toString());

    const myFollowingSet = new Set(myFollowing);
    const myFollowersSet = new Set(myFollowers);

    // Exclude self, already following, blocked, and dismissed
    const excludeIds = Array.from(
      new Set([currentIdStr, ...myFollowing, ...blockedIds, ...dismissedIds])
    );

    const [candidates, myPosts, myLikedPosts] = await Promise.all([
      User.find({ _id: { $nin: excludeIds } })
        .select('name username avatar bio location verified isPrivate followers following followRequests createdAt')
        .limit(80)
        .lean(),
      Post.find({ author: currentId }).select('hashtags').lean(),
      Post.find({ $or: [{ likes: currentId }, { 'reactions.user': currentId }] })
        .select('hashtags')
        .limit(40)
        .lean(),
    ]);

    // Build current user's interest hashtags
    const myInterests = new Set();
    [...myPosts, ...myLikedPosts].forEach((p) => {
      (p.hashtags || []).forEach((t) => myInterests.add(t.toLowerCase()));
    });

    // Fetch hashtags for candidate authors in one query
    const candidateIds = candidates.map((c) => c._id);
    const candidatePosts = candidateIds.length
      ? await Post.find({ author: { $in: candidateIds } })
          .select('author hashtags')
          .lean()
      : [];

    const candidateTagsMap = new Map();
    const candidatePostCount = new Map();
    for (const p of candidatePosts) {
      const aid = p.author.toString();
      candidatePostCount.set(aid, (candidatePostCount.get(aid) || 0) + 1);
      if (!candidateTagsMap.has(aid)) candidateTagsMap.set(aid, new Set());
      (p.hashtags || []).forEach((t) => candidateTagsMap.get(aid).add(t.toLowerCase()));
    }

    // Lookup names of my connections for friendly "Followed by @maya" label
    const myConnectionUsers = myFollowing.length
      ? await User.find({ _id: { $in: myFollowing } }).select('name username avatar').lean()
      : [];
    const connectionMap = new Map(myConnectionUsers.map((u) => [u._id.toString(), u]));

    const myCity = (req.user.location || '').split(',')[0].trim().toLowerCase();

    const scored = candidates.map((c) => {
      const cid = c._id.toString();
      const cFollowers = (c.followers || []).map((id) => id.toString());
      const cFollowing = (c.following || []).map((id) => id.toString());
      const cRequests = (c.followRequests || []).map((id) => id.toString());

      // Mutual friends: people I follow who also follow candidate
      const mutualIds = cFollowers.filter((id) => myFollowingSet.has(id));
      const mutualUsers = mutualIds
        .slice(0, 2)
        .map((id) => connectionMap.get(id))
        .filter(Boolean);

      const followsYou = myFollowersSet.has(cid) || cFollowing.includes(currentIdStr);
      const hasRequestedFollow = cRequests.includes(currentIdStr);

      const cTags = candidateTagsMap.get(cid) || new Set();
      const sharedInterests = Array.from(cTags).filter((t) => myInterests.has(t)).slice(0, 3);

      const candCity = (c.location || '').split(',')[0].trim().toLowerCase();
      const sameLocation = Boolean(myCity && candCity && myCity === candCity);

      let score = 0;
      score += mutualIds.length * 10;
      if (followsYou) score += 8;
      score += sharedInterests.length * 4;
      if (sameLocation) score += 5;
      score += Math.min(3, Math.floor(cFollowers.length / 2));
      score += Math.min(2, candidatePostCount.get(cid) || 0);
      if (c.verified) score += 1;

      const reasons = [];
      if (mutualIds.length > 0) {
        const firstName = mutualUsers[0]?.username;
        reasons.push({
          type: 'mutual',
          label:
            mutualIds.length === 1 && firstName
              ? `Followed by @${firstName}`
              : `${mutualIds.length} mutual friend${mutualIds.length > 1 ? 's' : ''}`,
        });
      }
      if (followsYou) {
        reasons.push({ type: 'follows_you', label: 'Follows you' });
      }
      if (sharedInterests.length > 0) {
        reasons.push({
          type: 'interest',
          label: `Likes ${sharedInterests.slice(0, 2).map((t) => `#${t}`).join(', ')}`,
        });
      }
      if (sameLocation) {
        reasons.push({
          type: 'location',
          label: `Near ${c.location.split(',')[0].trim()}`,
        });
      }
      if (reasons.length === 0) {
        reasons.push({ type: 'popular', label: 'Suggested for you' });
      }

      return {
        _id: c._id,
        name: c.name,
        username: c.username,
        avatar: c.avatar,
        bio: c.bio,
        location: c.location,
        verified: c.verified,
        isPrivate: Boolean(c.isPrivate),
        followersCount: cFollowers.length,
        postsCount: candidatePostCount.get(cid) || 0,
        isFollowing: false,
        hasRequestedFollow,
        followsYou,
        mutualCount: mutualIds.length,
        mutualUsers,
        sharedInterests,
        sameLocation,
        reason: reasons[0].label,
        reasons,
        score,
      };
    });

    let filtered = scored;
    if (filterType === 'mutual') {
      filtered = scored.filter((u) => u.mutualCount > 0);
    } else if (filterType === 'follows_you') {
      filtered = scored.filter((u) => u.followsYou);
    } else if (filterType === 'interests') {
      filtered = scored.filter((u) => u.sharedInterests.length > 0);
    }

    filtered.sort((a, b) => b.score - a.score || b.followersCount - a.followersCount);

    res.json({
      users: filtered.slice(0, limit),
      totalAvailable: scored.length,
      dismissedCount: dismissedIds.length,
    });
  } catch (err) {
    next(err);
  }
}

async function dismissSuggestion(req, res, next) {
  try {
    const targetId = req.params.id;
    await User.findByIdAndUpdate(req.user._id, {
      $addToSet: { dismissedSuggestions: targetId },
    });
    res.json({ message: 'Suggestion dismissed.' });
  } catch (err) {
    next(err);
  }
}

async function resetDismissedSuggestions(req, res, next) {
  try {
    await User.findByIdAndUpdate(req.user._id, {
      $set: { dismissedSuggestions: [] },
    });
    res.json({ message: 'Dismissed suggestions restored.' });
  } catch (err) {
    next(err);
  }
}

async function searchUsers(req, res, next) {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) {
      return res.json({ users: [] });
    }

    const blockedIds = await getBlockedUserIds(req.user);
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');

    const users = await User.find({
      _id: { $nin: blockedIds },
      $or: [{ name: regex }, { username: regex }, { bio: regex }],
    })
      .select('name username avatar bio verified isPrivate followers')
      .limit(20)
      .lean();

    const followingSet = new Set(req.user.following.map((id) => id.toString()));

    res.json({
      users: users.map((u) => ({
        ...u,
        followersCount: u.followers.length,
        isFollowing: followingSet.has(u._id.toString()),
      })),
    });
  } catch (err) {
    next(err);
  }
}

async function getFollowList(req, res, next) {
  try {
    const { username, type } = req.params;
    if (!['followers', 'following'].includes(type)) {
      return res.status(400).json({ message: 'Invalid list type.' });
    }

    const user = await User.findOne({ username: username.toLowerCase() })
      .populate(type, 'name username avatar bio verified followers')
      .lean();

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const followingSet = new Set(req.user.following.map((id) => id.toString()));
    const list = (user[type] || []).map((u) => ({
      _id: u._id,
      name: u.name,
      username: u.username,
      avatar: u.avatar,
      bio: u.bio,
      verified: u.verified,
      followersCount: (u.followers || []).length,
      isFollowing: followingSet.has(u._id.toString()),
    }));

    res.json({ users: list });
  } catch (err) {
    next(err);
  }
}

async function getFollowActivity(req, res, next) {
  try {
    const currentId = req.user._id;
    const actionFilter = req.query.action; // 'followed' | 'unfollowed' | undefined
    const eventQuery = { user: currentId };
    if (actionFilter === 'followed' || actionFilter === 'unfollowed') {
      eventQuery.action = actionFilter;
    }

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [me, events, gained30d, lost30d] = await Promise.all([
      User.findById(currentId)
        .populate('followers', 'name username avatar verified bio')
        .populate('following', 'name username avatar verified bio')
        .lean(),
      FollowEvent.find(eventQuery)
        .sort({ createdAt: -1 })
        .limit(100)
        .populate('actor', 'name username avatar verified')
        .lean(),
      FollowEvent.countDocuments({
        user: currentId,
        action: 'followed',
        createdAt: { $gte: thirtyDaysAgo },
      }),
      FollowEvent.countDocuments({
        user: currentId,
        action: 'unfollowed',
        createdAt: { $gte: thirtyDaysAgo },
      }),
    ]);

    const followers = me?.followers || [];
    const following = me?.following || [];
    const followerIdSet = new Set(followers.map((u) => u._id.toString()));
    const followingIdSet = new Set(following.map((u) => u._id.toString()));

    const notFollowingBack = following.filter((u) => !followerIdSet.has(u._id.toString()));
    const fans = followers.filter((u) => !followingIdSet.has(u._id.toString()));
    const mutuals = following.filter((u) => followerIdSet.has(u._id.toString()));

    res.json({
      stats: {
        followersCount: followers.length,
        followingCount: following.length,
        mutualCount: mutuals.length,
        notFollowingBackCount: notFollowingBack.length,
        fansCount: fans.length,
        gained30d,
        lost30d,
      },
      events: events.filter((e) => e.actor),
      notFollowingBack,
      fans,
      mutuals,
    });
  } catch (err) {
    next(err);
  }
}

async function clearFollowActivity(req, res, next) {
  try {
    await FollowEvent.deleteMany({ user: req.user._id });
    res.json({ message: 'Follow activity history cleared.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getProfile,
  updateProfile,
  toggleFollow,
  getFollowRequests,
  acceptFollowRequest,
  declineFollowRequest,
  toggleBlockUser,
  getBlockedUsers,
  getSuggestions,
  dismissSuggestion,
  resetDismissedSuggestions,
  getFollowActivity,
  clearFollowActivity,
  searchUsers,
  getFollowList,
};
