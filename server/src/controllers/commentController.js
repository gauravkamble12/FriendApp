const Comment = require('../models/Comment');
const Post = require('../models/Post');
const { createAndEmitNotification } = require('../utils/notifications');
const { emitToAll } = require('../socket');
const { canAccessPost } = require('../utils/privacy');

async function getComments(req, res, next) {
  try {
    const { postId } = req.params;
    const post = await Post.findById(postId).select('_id author status').lean();
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }
    if (!(await canAccessPost(post, req.user))) {
      return res.status(403).json({ message: 'Not authorized to view comments on this post.' });
    }

    const comments = await Comment.find({ post: postId })
      .sort({ createdAt: 1 })
      .populate('author', 'name username avatar verified')
      .lean();

    const userIdStr = req.user._id.toString();
    res.json({
      comments: comments.map((c) => ({
        ...c,
        parentComment: c.parentComment ? c.parentComment.toString() : null,
        likesCount: (c.likes || []).length,
        isLiked: (c.likes || []).some((id) => id.toString() === userIdStr),
      })),
    });
  } catch (err) {
    next(err);
  }
}

async function addComment(req, res, next) {
  try {
    const { postId } = req.params;
    const content = String(req.body.content || '').trim();
    const parentCommentId = req.body.parentComment || null;

    if (!content) {
      return res.status(400).json({ message: 'Comment cannot be empty.' });
    }

    const post = await Post.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found.' });
    }
    if (!(await canAccessPost(post, req.user))) {
      return res.status(403).json({ message: 'Not authorized to comment on this post.' });
    }

    let parentDoc = null;
    if (parentCommentId) {
      parentDoc = await Comment.findOne({ _id: parentCommentId, post: post._id });
      if (!parentDoc) {
        return res.status(404).json({ message: 'Parent comment not found.' });
      }
    }

    const comment = await Comment.create({
      post: post._id,
      author: req.user._id,
      parentComment: parentDoc ? parentDoc._id : null,
      content,
    });

    post.commentsCount = await Comment.countDocuments({ post: post._id });
    await post.save();

    const populated = await Comment.findById(comment._id)
      .populate('author', 'name username avatar verified')
      .lean();

    const formatted = {
      ...populated,
      parentComment: populated.parentComment ? populated.parentComment.toString() : null,
      likesCount: 0,
      isLiked: false,
    };

    if (parentDoc) {
      await createAndEmitNotification({
        recipient: parentDoc.author,
        sender: req.user._id,
        type: 'reply',
        post: post._id,
        text: content.slice(0, 120),
      });
    } else {
      await createAndEmitNotification({
        recipient: post.author,
        sender: req.user._id,
        type: 'comment',
        post: post._id,
        text: content.slice(0, 120),
      });
    }

    emitToAll('comment:created', {
      postId: post._id.toString(),
      commentsCount: post.commentsCount,
      comment: formatted,
    });

    res.status(201).json({
      comment: formatted,
      commentsCount: post.commentsCount,
    });
  } catch (err) {
    next(err);
  }
}

async function deleteComment(req, res, next) {
  try {
    const comment = await Comment.findById(req.params.commentId);
    if (!comment) {
      return res.status(404).json({ message: 'Comment not found.' });
    }

    const post = await Post.findById(comment.post);
    const isAuthor = comment.author.toString() === req.user._id.toString();
    const isPostOwner = post && post.author.toString() === req.user._id.toString();

    if (!isAuthor && !isPostOwner) {
      return res.status(403).json({ message: 'Not authorized to delete this comment.' });
    }

    await Comment.deleteMany({ $or: [{ _id: comment._id }, { parentComment: comment._id }] });

    let commentsCount = 0;
    if (post) {
      commentsCount = await Comment.countDocuments({ post: post._id });
      post.commentsCount = commentsCount;
      await post.save();
    }

    emitToAll('comment:deleted', {
      postId: comment.post.toString(),
      commentId: comment._id.toString(),
      commentsCount,
    });

    res.json({ message: 'Comment deleted.', commentsCount });
  } catch (err) {
    next(err);
  }
}

async function toggleCommentLike(req, res, next) {
  try {
    const comment = await Comment.findById(req.params.commentId);
    if (!comment) {
      return res.status(404).json({ message: 'Comment not found.' });
    }

    const userId = req.user._id;
    const alreadyLiked = comment.likes.some((id) => id.toString() === userId.toString());

    if (alreadyLiked) {
      comment.likes.pull(userId);
    } else {
      comment.likes.push(userId);
    }
    await comment.save();

    if (!alreadyLiked) {
      await createAndEmitNotification({
        recipient: comment.author,
        sender: userId,
        type: 'comment_like',
        post: comment.post,
        text: comment.content.slice(0, 80),
      });
    }

    res.json({ liked: !alreadyLiked, likesCount: comment.likes.length });
  } catch (err) {
    next(err);
  }
}

module.exports = { getComments, addComment, deleteComment, toggleCommentLike };
