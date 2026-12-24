const Post = require('../models/Post');
const AiChatSession = require('../models/AiChatSession');
const {
  getEngineCapabilities,
  analyzeAndIndexPost,
  answerPostQuestion,
  answerGlobalQuestion,
  composeCaption,
  generateCatchMeUpDigest,
  generatePostQuiz,
} = require('../services/ragService');
const { getBlockedUserIds, getHiddenPrivateAuthorIds, canAccessPost } = require('../utils/privacy');

async function getAiStatus(_req, res) {
  res.json(getEngineCapabilities());
}

async function analyzePost(req, res, next) {
  try {
    const post = await Post.findById(req.params.postId).select('_id author status');
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }
    if (!(await canAccessPost(post, req.user))) {
      return res.status(403).json({ message: 'Not authorized to analyze this post.' });
    }
    const analysis = await analyzeAndIndexPost(post._id);
    res.json({ aiAnalysis: analysis, ...getEngineCapabilities() });
  } catch (err) {
    next(err);
  }
}

async function getPostAnalysis(req, res, next) {
  try {
    const post = await Post.findById(req.params.postId)
      .select('aiAnalysis media content author status')
      .lean();
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }
    if (!(await canAccessPost(post, req.user))) {
      return res.status(403).json({ message: 'Not authorized to view analysis for this post.' });
    }
    res.json({ aiAnalysis: post.aiAnalysis || { status: 'none' }, ...getEngineCapabilities() });
  } catch (err) {
    next(err);
  }
}

async function askPostAssistant(req, res, next) {
  try {
    const question = String(req.body.question || '').trim();
    const history = Array.isArray(req.body.history) ? req.body.history : [];

    if (!question) {
      return res.status(400).json({ message: 'Please enter a question.' });
    }

    const post = await Post.findById(req.params.postId).select('_id author status').lean();
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }
    if (!(await canAccessPost(post, req.user))) {
      return res.status(403).json({ message: 'Not authorized to query this post.' });
    }

    const result = await answerPostQuestion({
      postId: req.params.postId,
      question,
      history,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function askGlobalAssistant(req, res, next) {
  try {
    const question = String(req.body.question || '').trim();
    const conversationId = req.body.conversationId || null;
    if (!question) {
      return res.status(400).json({ message: 'Please enter a question.' });
    }

    const [blockedIds, hiddenPrivateIds] = await Promise.all([
      getBlockedUserIds(req.user),
      getHiddenPrivateAuthorIds(req.user),
    ]);
    const excludedAuthorIds = Array.from(new Set([...blockedIds, ...hiddenPrivateIds]));

    const result = await answerGlobalQuestion({ question, excludedAuthorIds });

    // Persist chat turn into MongoDB AiChatSession
    let session = null;
    if (conversationId) {
      session = await AiChatSession.findOne({ _id: conversationId, user: req.user._id });
    }
    if (!session) {
      session = new AiChatSession({
        user: req.user._id,
        title: question.slice(0, 60) + (question.length > 60 ? '...' : ''),
        messages: [],
      });
    }

    session.messages.push(
      { role: 'user', content: question },
      {
        role: 'assistant',
        content: result.answer,
        citations: result.citations || [],
        engine: result.engine || '',
      }
    );
    await session.save();

    res.json({
      ...result,
      conversationId: session._id,
      title: session.title,
    });
  } catch (err) {
    next(err);
  }
}

async function composePostCaption(req, res, next) {
  try {
    const draft = String(req.body.draft || '').trim();
    const action = String(req.body.action || 'polish').trim();
    const result = await composeCaption({ draft, action });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function getConversations(req, res, next) {
  try {
    const sessions = await AiChatSession.find({ user: req.user._id })
      .sort({ updatedAt: -1 })
      .limit(30)
      .select('title updatedAt createdAt messages')
      .lean();

    res.json({
      conversations: sessions.map((s) => ({
        _id: s._id,
        title: s.title,
        messagesCount: (s.messages || []).length,
        updatedAt: s.updatedAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

async function getConversationById(req, res, next) {
  try {
    const session = await AiChatSession.findOne({
      _id: req.params.id,
      user: req.user._id,
    }).lean();
    if (!session) {
      return res.status(404).json({ message: 'AI chat not found.' });
    }
    res.json({ conversation: session });
  } catch (err) {
    next(err);
  }
}

async function deleteConversation(req, res, next) {
  try {
    const deleted = await AiChatSession.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ message: 'AI chat not found.' });
    }
    res.json({ message: 'AI chat deleted.' });
  } catch (err) {
    next(err);
  }
}

async function getCatchMeUp(req, res, next) {
  try {
    const rawHours = Number(req.query.hours) || 24;
    const hours = [24, 72, 168].includes(rawHours) ? rawHours : 24;
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);

    const [blockedIds, hiddenPrivateIds] = await Promise.all([
      getBlockedUserIds(req.user),
      getHiddenPrivateAuthorIds(req.user),
    ]);
    const excludedAuthorIds = Array.from(new Set([...blockedIds, ...hiddenPrivateIds]));

    const filter = {
      status: { $ne: 'draft' },
      createdAt: { $gte: since },
      ...(excludedAuthorIds.length ? { author: { $nin: excludedAuthorIds } } : {}),
    };

    const posts = await Post.find(filter)
      .sort({ createdAt: -1 })
      .limit(20)
      .populate('author', 'name username avatar verified')
      .lean();

    const digest = await generateCatchMeUpDigest({ posts, hours });
    res.json(digest);
  } catch (err) {
    next(err);
  }
}

async function getPostQuiz(req, res, next) {
  try {
    const post = await Post.findById(req.params.postId).select('_id author status').lean();
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }
    if (!(await canAccessPost(post, req.user))) {
      return res.status(403).json({ message: 'Not authorized to generate a quiz for this post.' });
    }

    const quiz = await generatePostQuiz({
      postId: post._id,
      count: Number(req.body?.count) || 5,
    });
    res.json(quiz);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getAiStatus,
  analyzePost,
  getPostAnalysis,
  askPostAssistant,
  askGlobalAssistant,
  composePostCaption,
  getConversations,
  getConversationById,
  deleteConversation,
  getCatchMeUp,
  getPostQuiz,
};
