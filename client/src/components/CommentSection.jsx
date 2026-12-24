import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Trash2, Send, BadgeCheck, CornerDownRight } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import Avatar from './Avatar';
import { timeAgo, getErrorMessage } from '../utils/format';

export default function CommentSection({ postId, postAuthorId, onCountChange }) {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState(null); // comment object being replied to
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get(`/comments/post/${postId}`)
      .then(({ data }) => {
        if (active) setComments(data.comments || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [postId]);

  useEffect(() => {
    if (!socket) return;

    const handleNewComment = (payload) => {
      if (payload.postId !== postId) return;
      setComments((prev) => {
        if (prev.some((c) => c._id === payload.comment._id)) return prev;
        return [...prev, payload.comment];
      });
      onCountChange?.(payload.commentsCount);
    };

    const handleDeletedComment = (payload) => {
      if (payload.postId !== postId) return;
      setComments((prev) =>
        prev.filter((c) => c._id !== payload.commentId && c.parentComment !== payload.commentId)
      );
      onCountChange?.(payload.commentsCount);
    };

    socket.on('comment:created', handleNewComment);
    socket.on('comment:deleted', handleDeletedComment);
    return () => {
      socket.off('comment:created', handleNewComment);
      socket.off('comment:deleted', handleDeletedComment);
    };
  }, [socket, postId, onCountChange]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      const { data } = await api.post(`/comments/post/${postId}`, {
        content: trimmed,
        parentComment: replyTo?._id || null,
      });
      setComments((prev) => {
        if (prev.some((c) => c._id === data.comment._id)) return prev;
        return [...prev, data.comment];
      });
      setText('');
      setReplyTo(null);
      onCountChange?.(data.commentsCount);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to post comment.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (commentId) => {
    try {
      const { data } = await api.delete(`/comments/${commentId}`);
      setComments((prev) =>
        prev.filter((c) => c._id !== commentId && c.parentComment !== commentId)
      );
      onCountChange?.(data.commentsCount);
      toast.success('Comment removed');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not delete comment.'));
    }
  };

  const handleLikeComment = async (commentId) => {
    try {
      const { data } = await api.post(`/comments/${commentId}/like`);
      setComments((prev) =>
        prev.map((c) =>
          c._id === commentId
            ? { ...c, isLiked: data.liked, likesCount: data.likesCount }
            : c
        )
      );
    } catch {
      toast.error('Failed to like comment');
    }
  };

  const topLevel = comments.filter((c) => !c.parentComment);
  const repliesMap = comments.reduce((acc, c) => {
    if (c.parentComment) {
      acc[c.parentComment] = acc[c.parentComment] || [];
      acc[c.parentComment].push(c);
    }
    return acc;
  }, {});

  const renderComment = (comment, isReply = false) => {
    const canDelete = comment.author?._id === user?._id || postAuthorId === user?._id;
    const replies = repliesMap[comment._id] || [];

    return (
      <div key={comment._id} className={isReply ? 'ml-8 mt-2' : ''}>
        <div className="flex items-start gap-2.5 group">
          <Link to={`/profile/${comment.author?.username}`}>
            <Avatar user={comment.author} size="xs" />
          </Link>
          <div className="flex-1 min-w-0">
            <div className="bg-slate-100 dark:bg-slate-800/80 rounded-2xl px-3.5 py-2">
              <div className="flex items-center gap-1.5">
                <Link
                  to={`/profile/${comment.author?.username}`}
                  className="text-xs font-semibold text-slate-900 dark:text-slate-100 hover:underline flex items-center gap-1"
                >
                  {comment.author?.name}
                  {comment.author?.verified && <BadgeCheck className="w-3 h-3 text-brand-500" />}
                </Link>
                <span className="text-[11px] text-slate-400">{timeAgo(comment.createdAt)}</span>
              </div>
              <p className="text-sm text-slate-800 dark:text-slate-200 mt-0.5 break-words">
                {comment.content}
              </p>
            </div>
            <div className="flex items-center gap-3 px-2 mt-1">
              <button
                onClick={() => handleLikeComment(comment._id)}
                className={`inline-flex items-center gap-1 text-[11px] font-medium transition ${
                  comment.isLiked ? 'text-rose-500' : 'text-slate-400 hover:text-rose-500'
                }`}
              >
                <Heart className={`w-3 h-3 ${comment.isLiked ? 'fill-current' : ''}`} />
                {comment.likesCount > 0 ? comment.likesCount : 'Like'}
              </button>
              {!isReply && (
                <button
                  onClick={() => setReplyTo(comment)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-brand-600 transition"
                >
                  <CornerDownRight className="w-3 h-3" />
                  Reply
                </button>
              )}
              {canDelete && (
                <button
                  onClick={() => handleDelete(comment._id)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition"
                >
                  <Trash2 className="w-3 h-3" />
                  Delete
                </button>
              )}
            </div>
          </div>
        </div>
        {replies.length > 0 && replies.map((r) => renderComment(r, true))}
      </div>
    );
  };

  return (
    <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
      {replyTo && (
        <div className="flex items-center justify-between text-xs bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 px-3 py-1.5 rounded-xl">
          <span>
            Replying to <strong>@{replyTo.author?.username}</strong>
          </span>
          <button
            onClick={() => setReplyTo(null)}
            className="font-semibold hover:underline"
          >
            Cancel
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
        <Avatar user={user} size="xs" />
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={replyTo ? `Reply to @${replyTo.author?.username}...` : 'Write a comment...'}
          maxLength={1000}
          className="flex-1 min-w-0 rounded-full bg-slate-100 dark:bg-slate-800 px-3.5 sm:px-4 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
        />
        <button
          type="submit"
          disabled={submitting || !text.trim()}
          className="p-2 rounded-full bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-50 transition"
          aria-label="Send comment"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      {loading ? (
        <p className="text-xs text-slate-400 py-2">Loading comments...</p>
      ) : topLevel.length === 0 ? (
        <p className="text-xs text-slate-400 py-1">No comments yet. Be the first to reply!</p>
      ) : (
        <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
          {topLevel.map((comment) => renderComment(comment, false))}
        </div>
      )}
    </div>
  );
}
