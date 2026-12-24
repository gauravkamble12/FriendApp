const Story = require('../models/Story');
const { persistUploadedFile, removeUploadedMedia } = require('../config/upload');
const { emitToAll } = require('../socket');
const { getBlockedUserIds, getHiddenPrivateAuthorIds } = require('../utils/privacy');

async function getStories(req, res, next) {
  try {
    const now = new Date();
    const [blockedIds, hiddenPrivateIds] = await Promise.all([
      getBlockedUserIds(req.user),
      getHiddenPrivateAuthorIds(req.user),
    ]);
    const excluded = Array.from(new Set([...blockedIds, ...hiddenPrivateIds]));

    const stories = await Story.find({
      expiresAt: { $gt: now },
      ...(excluded.length ? { author: { $nin: excluded } } : {}),
    })
      .sort({ createdAt: 1 })
      .populate('author', 'name username avatar verified')
      .populate('viewers.user', 'name username avatar')
      .lean();

    const currentUserId = req.user._id.toString();
    const groupMap = new Map();

    for (const s of stories) {
      if (!s.author) continue;
      const authorId = s.author._id.toString();
      const viewedByMe = (s.viewers || []).some(
        (v) => (v.user?._id || v.user)?.toString() === currentUserId
      );

      const formatted = {
        _id: s._id,
        type: s.type,
        mediaUrl: s.mediaUrl,
        text: s.text,
        bgGradient: s.bgGradient,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
        viewedByMe,
        viewsCount: (s.viewers || []).length,
        viewers: authorId === currentUserId ? s.viewers : [],
      };

      if (!groupMap.has(authorId)) {
        groupMap.set(authorId, {
          user: s.author,
          stories: [],
          hasUnseen: false,
        });
      }

      const group = groupMap.get(authorId);
      group.stories.push(formatted);
      if (!viewedByMe && authorId !== currentUserId) {
        group.hasUnseen = true;
      }
    }

    // Put current user's stories first, then unseen, then seen
    const groups = Array.from(groupMap.values()).sort((a, b) => {
      const aMe = a.user._id.toString() === currentUserId;
      const bMe = b.user._id.toString() === currentUserId;
      if (aMe !== bMe) return aMe ? -1 : 1;
      if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
      return 0;
    });

    res.json({ storyGroups: groups });
  } catch (err) {
    next(err);
  }
}

async function createStory(req, res, next) {
  try {
    const text = String(req.body.text || '').trim();
    const bgGradient =
      String(req.body.bgGradient || '').trim() || 'from-indigo-600 via-purple-600 to-pink-500';
    let type = 'text';
    let mediaUrl = '';
    let mediaPublicId = '';

    if (req.file) {
      const uploaded = await persistUploadedFile(req.file, 'friendapp/stories');
      type = uploaded.type;
      mediaUrl = uploaded.url;
      mediaPublicId = uploaded.publicId;
    }

    if (!mediaUrl && !text) {
      return res.status(400).json({ message: 'Add text or attach a photo/video for your story.' });
    }

    const story = await Story.create({
      author: req.user._id,
      type,
      mediaUrl,
      mediaPublicId,
      text,
      bgGradient,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    const populated = await Story.findById(story._id)
      .populate('author', 'name username avatar verified')
      .lean();

    emitToAll('story:created', {
      storyId: populated._id.toString(),
      authorId: populated.author._id.toString(),
    });

    res.status(201).json({
      story: {
        ...populated,
        viewedByMe: false,
        viewsCount: 0,
        viewers: [],
      },
    });
  } catch (err) {
    next(err);
  }
}

async function viewStory(req, res, next) {
  try {
    const story = await Story.findById(req.params.id);
    if (!story) {
      return res.status(404).json({ message: 'Story not found or expired.' });
    }

    const userId = req.user._id.toString();
    if (story.author.toString() !== userId) {
      const alreadyViewed = story.viewers.some((v) => v.user?.toString() === userId);
      if (!alreadyViewed) {
        story.viewers.push({ user: req.user._id, viewedAt: new Date() });
        await story.save();
      }
    }

    res.json({ viewsCount: story.viewers.length });
  } catch (err) {
    next(err);
  }
}

async function deleteStory(req, res, next) {
  try {
    const story = await Story.findById(req.params.id);
    if (!story) {
      return res.status(404).json({ message: 'Story not found.' });
    }
    if (story.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can only delete your own stories.' });
    }

    if (story.mediaUrl) {
      await removeUploadedMedia({
        url: story.mediaUrl,
        publicId: story.mediaPublicId,
        type: story.type,
      });
    }
    await story.deleteOne();
    res.json({ message: 'Story deleted.' });
  } catch (err) {
    next(err);
  }
}

module.exports = { getStories, createStory, viewStory, deleteStory };
