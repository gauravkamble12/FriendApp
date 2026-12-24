const Post = require('../models/Post');
const { REACTION_TYPES } = require('../models/Post');
const Comment = require('../models/Comment');
const KnowledgeChunk = require('../models/KnowledgeChunk');
const User = require('../models/User');
const { persistUploadedFile, removeUploadedMedia } = require('../config/upload');
const { analyzeAndIndexPost } = require('../services/ragService');
const { extractHashtags, extractMentions } = require('../utils/hashtags');
const { createAndEmitNotification } = require('../utils/notifications');
const { emitToAll } = require('../socket');
const { getBlockedUserIds, getHiddenPrivateAuthorIds, canAccessPost } = require('../utils/privacy');

function summarizeReactions(post, userIdStr) {
  const counts = {};
  let myReaction = null;

  const reactionList = Array.isArray(post.reactions) ? post.reactions : [];
  for (const r of reactionList) {
    counts[r.type] = (counts[r.type] || 0) + 1;
    if ((r.user?._id || r.user)?.toString() === userIdStr) {
      myReaction = r.type;
    }
  }

  // Fallback for legacy likes array without matching reactions entry
  const likesCount = reactionList.length > 0 ? reactionList.length : (post.likes || []).length;
  const isLiked =
    Boolean(myReaction) || (post.likes || []).some((id) => id.toString() === userIdStr);

  const topReactions = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([type, count]) => ({ type, count }));

  return { likesCount, isLiked, myReaction, reactionCounts: counts, topReactions };
}

function formatPoll(poll, userIdStr) {
  if (!poll || !poll.options || poll.options.length === 0) return null;
  let totalVotes = 0;
  let userVotedOptionId = null;

  const options = poll.options.map((opt) => {
    const votes = opt.votes || [];
    totalVotes += votes.length;
    if (votes.some((id) => id.toString() === userIdStr)) {
      userVotedOptionId = opt._id.toString();
    }
    return {
      _id: opt._id,
      text: opt.text,
      votesCount: votes.length,
    };
  });

  const isExpired = Boolean(poll.expiresAt && new Date(poll.expiresAt) < new Date());
  return {
    question: poll.question || '',
    expiresAt: poll.expiresAt,
    isExpired,
    totalVotes,
    userVotedOptionId,
    options,
  };
}

function formatPost(post, currentUser) {
  const userIdStr = currentUser._id.toString();
  const savedSet = new Set((currentUser.savedPosts || []).map((id) => id.toString()));
  const rx = summarizeReactions(post, userIdStr);
  const reposts = post.reposts || [];

  return {
    ...post,
    ...rx,
    poll: formatPoll(post.poll, userIdStr),
    repostsCount: reposts.length,
    isReposted: reposts.some((id) => id.toString() === userIdStr),
    isSaved: savedSet.has(post._id.toString()),
    isPinned:
      Boolean(currentUser.pinnedPost) &&
      currentUser.pinnedPost.toString() === post._id.toString(),
  };
}

async function notifyMentions(mentions, senderId, postId, snippet) {
  if (!mentions.length) return;
  const users = await User.find({ username: { $in: mentions } }).select('_id').lean();
  await Promise.all(
    users.map((u) =>
      createAndEmitNotification({
        recipient: u._id,
        sender: senderId,
        type: 'mention',
        post: postId,
        text: snippet,
      })
    )
  );
}

async function getFeed(req, res, next) {
  try {
    const feed = req.query.feed || 'all'; // 'all' | 'following' | 'media' | 'polls'
    const tag = req.query.tag ? String(req.query.tag).replace(/^#/, '').toLowerCase() : '';
    const q = String(req.query.q || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const [blockedIds, hiddenPrivateIds] = await Promise.all([
      getBlockedUserIds(req.user),
      getHiddenPrivateAuthorIds(req.user),
    ]);
    const excludedAuthorIds = Array.from(new Set([...blockedIds, ...hiddenPrivateIds]));

    const filter = { status: { $ne: 'draft' } };
    if (feed === 'following') {
      filter.author = {
        $in: [req.user._id, ...req.user.following],
        $nin: blockedIds,
      };
    } else {
      if (excludedAuthorIds.length > 0) {
        filter.author = { $nin: excludedAuthorIds };
      }
      if (feed === 'media') {
        filter['media.0'] = { $exists: true };
      } else if (feed === 'polls') {
        filter['poll.options.0'] = { $exists: true };
      }
    }
    if (tag) {
      filter.hashtags = tag;
    }
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.content = new RegExp(escaped, 'i');
    }

    const [posts, total] = await Promise.all([
      Post.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('author', 'name username avatar verified')
        .lean(),
      Post.countDocuments(filter),
    ]);

    res.json({
      posts: posts.map((p) => formatPost(p, req.user)),
      page,
      totalPages: Math.ceil(total / limit),
      hasMore: skip + posts.length < total,
      total,
    });
  } catch (err) {
    next(err);
  }
}

async function getPostById(req, res, next) {
  try {
    const post = await Post.findById(req.params.id)
      .populate('author', 'name username avatar verified')
      .lean();

    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }

    const allowed = await canAccessPost(post, req.user);
    if (!allowed) {
      return res.status(403).json({ message: 'You do not have permission to view this post.' });
    }

    res.json({ post: formatPost(post, req.user) });
  } catch (err) {
    next(err);
  }
}

async function getUserPosts(req, res, next) {
  try {
    const user = await User.findOne({ username: req.params.username.toLowerCase() }).lean();
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const isSelf = user._id.toString() === req.user._id.toString();
    const isFollowing = user.followers.some((id) => id.toString() === req.user._id.toString());
    if (user.isPrivate && !isSelf && !isFollowing) {
      return res.json({ posts: [], isPrivateLocked: true });
    }

    const tab = req.query.tab || 'posts'; // 'posts' | 'media' | 'reposts' | 'likes' | 'saved'
    let filter = { author: user._id, status: { $ne: 'draft' } };

    if (tab === 'media') {
      filter = { author: user._id, status: { $ne: 'draft' }, 'media.0': { $exists: true } };
    } else if (tab === 'reposts') {
      filter = { reposts: user._id, status: { $ne: 'draft' } };
    } else if (tab === 'likes') {
      filter = {
        status: { $ne: 'draft' },
        $or: [{ likes: user._id }, { 'reactions.user': user._id }],
      };
    } else if (tab === 'saved') {
      if (user._id.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Saved posts are private.' });
      }
      filter = { _id: { $in: req.user.savedPosts || [] }, status: { $ne: 'draft' } };
    }

    const posts = await Post.find(filter)
      .sort({ createdAt: -1 })
      .populate('author', 'name username avatar verified')
      .lean();

    const formatted = posts.map((p) => {
      const f = formatPost(p, req.user);
      f.isPinned = Boolean(user.pinnedPost && user.pinnedPost.toString() === p._id.toString());
      return f;
    });

    if (tab === 'posts') {
      formatted.sort((a, b) => Number(b.isPinned) - Number(a.isPinned));
    }

    res.json({ posts: formatted });
  } catch (err) {
    next(err);
  }
}

async function getSavedPosts(req, res, next) {
  try {
    const posts = await Post.find({
      _id: { $in: req.user.savedPosts || [] },
      status: { $ne: 'draft' },
    })
      .sort({ createdAt: -1 })
      .populate('author', 'name username avatar verified')
      .lean();

    res.json({ posts: posts.map((p) => formatPost(p, req.user)) });
  } catch (err) {
    next(err);
  }
}

async function getDrafts(req, res, next) {
  try {
    const now = new Date();
    const drafts = await Post.find({
      author: req.user._id,
      status: 'draft',
      $or: [{ draftExpiresAt: null }, { draftExpiresAt: { $gt: now } }],
    })
      .sort({ updatedAt: -1 })
      .populate('author', 'name username avatar verified')
      .lean();

    res.json({ drafts: drafts.map((d) => formatPost(d, req.user)) });
  } catch (err) {
    next(err);
  }
}

async function publishDraft(req, res, next) {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: 'Draft not found.' });
    }
    if (post.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can only publish your own drafts.' });
    }
    if (post.status !== 'draft') {
      return res.status(400).json({ message: 'This post is already published.' });
    }

    post.status = 'published';
    post.draftExpiresAt = null;
    post.createdAt = new Date();
    await post.save();

    await notifyMentions(post.mentions || [], req.user._id, post._id, (post.content || '').slice(0, 100));
    setImmediate(() => {
      analyzeAndIndexPost(post._id).catch(() => {});
    });

    const populated = await Post.findById(post._id)
      .populate('author', 'name username avatar verified')
      .lean();

    const formatted = formatPost(populated, req.user);
    emitToAll('post:created', {
      ...populated,
      likesCount: 0,
      isLiked: false,
      myReaction: null,
      topReactions: [],
      reactionCounts: {},
      repostsCount: 0,
      isReposted: false,
      isSaved: false,
      poll: formatPoll(populated.poll, ''),
    });

    res.json({ message: 'Draft published!', post: formatted });
  } catch (err) {
    next(err);
  }
}

async function createPost(req, res, next) {
  try {
    const content = String(req.body.content || '').trim();
    const files = req.files || [];

    // Optional poll payload
    let pollData = null;
    if (req.body.poll) {
      const parsed = typeof req.body.poll === 'string' ? JSON.parse(req.body.poll) : req.body.poll;
      const validOptions = (parsed.options || [])
        .map((opt) => String(opt || '').trim())
        .filter(Boolean)
        .slice(0, 4);

      if (validOptions.length >= 2) {
        const hours = Math.min(168, Math.max(1, Number(parsed.durationHours) || 24));
        pollData = {
          question: String(parsed.question || '').trim().slice(0, 200),
          options: validOptions.map((text) => ({ text: text.slice(0, 100), votes: [] })),
          expiresAt: new Date(Date.now() + hours * 60 * 60 * 1000),
        };
      }
    }

    if (!content && files.length === 0 && !pollData) {
      return res.status(400).json({ message: 'Write something, create a poll, or attach media.' });
    }

    const media = await Promise.all(
      files.map((file) => persistUploadedFile(file, 'friendapp/posts'))
    );

    const hashtags = extractHashtags(content);
    const mentions = extractMentions(content);

    const isDraft = req.body.status === 'draft';
    const rawHours = Number(req.body.draftDurationHours) || 168; // default 7 days
    const allowedHours = [24, 72, 168].includes(rawHours) ? rawHours : 168;
    const draftExpiresAt = isDraft ? new Date(Date.now() + allowedHours * 60 * 60 * 1000) : null;

    const post = await Post.create({
      author: req.user._id,
      content,
      media,
      hashtags,
      mentions,
      poll: pollData,
      status: isDraft ? 'draft' : 'published',
      draftExpiresAt,
    });

    if (!isDraft) {
      await notifyMentions(mentions, req.user._id, post._id, content.slice(0, 100));

      // Automatically analyze & index post text + attached documents for the RAG AI Assistant
      setImmediate(() => {
        analyzeAndIndexPost(post._id, files).catch(() => {});
      });
    }

    const populated = await Post.findById(post._id)
      .populate('author', 'name username avatar verified')
      .lean();

    const formatted = formatPost(populated, req.user);

    if (!isDraft) {
      emitToAll('post:created', {
        ...populated,
        likesCount: 0,
        isLiked: false,
        myReaction: null,
        topReactions: [],
        reactionCounts: {},
        repostsCount: 0,
        isReposted: false,
        isSaved: false,
        poll: formatPoll(populated.poll, ''),
      });
    }

    res.status(201).json({ post: formatted, isDraft });
  } catch (err) {
    next(err);
  }
}

async function updatePost(req, res, next) {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }
    if (!(await canAccessPost(post, req.user))) {
      return res.status(403).json({ message: 'You do not have permission to react to this post.' });
    }
    if (post.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can only edit your own posts.' });
    }

    const content = String(req.body.content || '').trim();
    if (!content && post.media.length === 0 && !post.poll?.options?.length) {
      return res.status(400).json({ message: 'Post cannot be empty.' });
    }

    post.content = content;
    post.hashtags = extractHashtags(content);
    post.mentions = extractMentions(content);
    if (post.status === 'draft' && req.body.draftDurationHours) {
      const hrs = [24, 72, 168].includes(Number(req.body.draftDurationHours))
        ? Number(req.body.draftDurationHours)
        : 168;
      post.draftExpiresAt = new Date(Date.now() + hrs * 60 * 60 * 1000);
    }
    await post.save();

    const populated = await Post.findById(post._id)
      .populate('author', 'name username avatar verified')
      .lean();

    if (post.status !== 'draft') {
      emitToAll('post:updated', {
        _id: populated._id,
        content: populated.content,
        hashtags: populated.hashtags,
      });
    }

    res.json({ post: formatPost(populated, req.user) });
  } catch (err) {
    next(err);
  }
}

async function deletePost(req, res, next) {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }
    if (!(await canAccessPost(post, req.user))) {
      return res.status(403).json({ message: 'You do not have permission to react to this post.' });
    }
    if (post.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can only delete your own posts.' });
    }

    await Promise.all(post.media.map((item) => removeUploadedMedia(item)));
    await Promise.all([
      Comment.deleteMany({ post: post._id }),
      KnowledgeChunk.deleteMany({ post: post._id }),
      User.updateMany({}, { $pull: { savedPosts: post._id } }),
      User.updateOne({ _id: req.user._id, pinnedPost: post._id }, { $set: { pinnedPost: null } }),
      post.deleteOne(),
    ]);

    emitToAll('post:deleted', { postId: post._id.toString() });
    res.json({ message: 'Post deleted.' });
  } catch (err) {
    next(err);
  }
}

async function toggleReaction(req, res, next) {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }
    if (!(await canAccessPost(post, req.user))) {
      return res.status(403).json({ message: 'You do not have permission to react to this post.' });
    }

    const requestedType = REACTION_TYPES.includes(req.body?.type) ? req.body.type : 'love';
    const userId = req.user._id;
    const userIdStr = userId.toString();

    const existingIdx = post.reactions.findIndex((r) => r.user.toString() === userIdStr);
    let myReaction = null;

    if (existingIdx >= 0 && post.reactions[existingIdx].type === requestedType) {
      // Remove reaction (toggle off)
      post.reactions.splice(existingIdx, 1);
      post.likes.pull(userId);
    } else {
      if (existingIdx >= 0) {
        post.reactions[existingIdx].type = requestedType;
      } else {
        post.reactions.push({ user: userId, type: requestedType });
      }
      if (!post.likes.some((id) => id.toString() === userIdStr)) {
        post.likes.push(userId);
      }
      myReaction = requestedType;
    }

    await post.save();

    if (myReaction) {
      await createAndEmitNotification({
        recipient: post.author,
        sender: userId,
        type: 'reaction',
        post: post._id,
        text: myReaction,
      });
    }

    const rx = summarizeReactions(post.toObject(), userIdStr);
    emitToAll('post:liked', {
      postId: post._id.toString(),
      likesCount: rx.likesCount,
      reactionCounts: rx.reactionCounts,
      topReactions: rx.topReactions,
      userId: userIdStr,
      liked: Boolean(myReaction),
      myReaction,
    });

    res.json({
      liked: Boolean(myReaction),
      myReaction,
      likesCount: rx.likesCount,
      reactionCounts: rx.reactionCounts,
      topReactions: rx.topReactions,
    });
  } catch (err) {
    next(err);
  }
}

async function toggleLike(req, res, next) {
  req.body = { type: req.body?.type || 'love' };
  return toggleReaction(req, res, next);
}

async function votePoll(req, res, next) {
  try {
    const { optionId } = req.body;
    const post = await Post.findById(req.params.id);
    if (!post || !post.poll || !post.poll.options?.length) {
      return res.status(404).json({ message: 'Poll not found.' });
    }
    if (post.poll.expiresAt && new Date(post.poll.expiresAt) < new Date()) {
      return res.status(400).json({ message: 'This poll has ended.' });
    }

    const userId = req.user._id;
    const userIdStr = userId.toString();

    let found = false;
    for (const opt of post.poll.options) {
      opt.votes = opt.votes.filter((id) => id.toString() !== userIdStr);
      if (opt._id.toString() === optionId) {
        opt.votes.push(userId);
        found = true;
      }
    }

    if (!found) {
      return res.status(400).json({ message: 'Invalid poll option.' });
    }

    await post.save();
    const formattedPoll = formatPoll(post.poll, userIdStr);

    emitToAll('post:poll_voted', {
      postId: post._id.toString(),
      poll: formatPoll(post.poll, ''),
    });

    res.json({ poll: formattedPoll });
  } catch (err) {
    next(err);
  }
}

async function toggleRepost(req, res, next) {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }
    if (!(await canAccessPost(post, req.user))) {
      return res.status(403).json({ message: 'You do not have permission to react to this post.' });
    }

    const userId = req.user._id;
    const alreadyReposted = post.reposts.some((id) => id.toString() === userId.toString());

    if (alreadyReposted) {
      post.reposts.pull(userId);
    } else {
      post.reposts.push(userId);
    }
    await post.save();

    if (!alreadyReposted) {
      await createAndEmitNotification({
        recipient: post.author,
        sender: userId,
        type: 'repost',
        post: post._id,
        text: post.content ? post.content.slice(0, 80) : 'reposted your post',
      });
    }

    emitToAll('post:reposted', {
      postId: post._id.toString(),
      repostsCount: post.reposts.length,
    });

    res.json({ reposted: !alreadyReposted, repostsCount: post.reposts.length });
  } catch (err) {
    next(err);
  }
}

async function togglePinPost(req, res, next) {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }
    if (!(await canAccessPost(post, req.user))) {
      return res.status(403).json({ message: 'You do not have permission to react to this post.' });
    }
    if (post.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can only pin your own posts.' });
    }

    const isAlreadyPinned =
      req.user.pinnedPost && req.user.pinnedPost.toString() === post._id.toString();

    req.user.pinnedPost = isAlreadyPinned ? null : post._id;
    await req.user.save();

    res.json({ pinned: !isAlreadyPinned });
  } catch (err) {
    next(err);
  }
}

async function toggleSave(req, res, next) {
  try {
    const post = await Post.findById(req.params.id).select('_id');
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }

    const alreadySaved = (req.user.savedPosts || []).some(
      (id) => id.toString() === post._id.toString()
    );

    if (alreadySaved) {
      await User.findByIdAndUpdate(req.user._id, { $pull: { savedPosts: post._id } });
    } else {
      await User.findByIdAndUpdate(req.user._id, { $addToSet: { savedPosts: post._id } });
    }

    res.json({ saved: !alreadySaved });
  } catch (err) {
    next(err);
  }
}

async function getTrendingHashtags(_req, res, next) {
  try {
    const tags = await Post.aggregate([
      { $match: { status: { $ne: 'draft' } } },
      { $unwind: '$hashtags' },
      { $group: { _id: '$hashtags', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
      { $project: { _id: 0, tag: '$_id', count: 1 } },
    ]);

    res.json({ tags });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getFeed,
  getPostById,
  getUserPosts,
  getSavedPosts,
  getDrafts,
  publishDraft,
  createPost,
  updatePost,
  deletePost,
  toggleLike,
  toggleReaction,
  votePoll,
  toggleRepost,
  togglePinPost,
  toggleSave,
  getTrendingHashtags,
};
