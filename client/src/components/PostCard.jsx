import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Heart,
  MessageCircle,
  Bookmark,
  Share2,
  Repeat2,
  Pin,
  MoreHorizontal,
  Trash2,
  Pencil,
  Flag,
  BadgeCheck,
  Check,
  X,
  FileText,
  Download,
  GraduationCap,
} from 'lucide-react';
import { AiAssistantIcon } from './BrandLogo';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import Avatar from './Avatar';
import CommentSection from './CommentSection';
import MediaLightbox from './MediaLightbox';
import ReportModal from './ReportModal';
import AiAssistantModal from './AiAssistantModal';
import { timeAgo, formatCount, getErrorMessage } from '../utils/format';

const REACTIONS = [
  { type: 'love', emoji: '❤️', label: 'Love' },
  { type: 'like', emoji: '👍', label: 'Like' },
  { type: 'haha', emoji: '😂', label: 'Haha' },
  { type: 'wow', emoji: '😮', label: 'Wow' },
  { type: 'fire', emoji: '🔥', label: 'Fire' },
];

const REACTION_MAP = Object.fromEntries(REACTIONS.map((r) => [r.type, r]));

function renderRichText(text) {
  if (!text) return null;
  const regex = /(#[a-zA-Z0-9_]{2,30}|@[a-zA-Z0-9_.-]{3,30}|https?:\/\/[^\s]+)/g;
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    if (part.startsWith('#')) {
      const tag = part.slice(1).toLowerCase();
      return (
        <Link
          key={idx}
          to={`/explore?tag=${encodeURIComponent(tag)}`}
          className="text-brand-600 dark:text-brand-400 hover:underline font-medium"
        >
          {part}
        </Link>
      );
    }
    if (part.startsWith('@')) {
      const uname = part.slice(1).toLowerCase();
      return (
        <Link
          key={idx}
          to={`/profile/${uname}`}
          className="text-pink-600 dark:text-pink-400 hover:underline font-medium"
        >
          {part}
        </Link>
      );
    }
    if (part.startsWith('http://') || part.startsWith('https://')) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noreferrer"
          className="text-sky-600 dark:text-sky-400 hover:underline break-all"
        >
          {part}
        </a>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function PostCard({
  post,
  onPostUpdated,
  onPostDeleted,
  defaultShowComments = false,
}) {
  const { user } = useAuth();
  const [showComments, setShowComments] = useState(defaultShowComments);
  const [showReactions, setShowReactions] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(post.content || '');
  const [heartAnim, setHeartAnim] = useState(false);
  const [lightboxMedia, setLightboxMedia] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInitialTab, setAiInitialTab] = useState('chat');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isOwner = post.author?._id === user?._id;
  const activeReaction = post.myReaction ? REACTION_MAP[post.myReaction] : null;

  const handleReact = async (type = 'love') => {
    setShowReactions(false);
    setHeartAnim(true);
    setTimeout(() => setHeartAnim(false), 300);

    try {
      const { data } = await api.post(`/posts/${post._id}/react`, { type });
      onPostUpdated?.({
        ...post,
        isLiked: data.liked,
        myReaction: data.myReaction,
        likesCount: data.likesCount,
        reactionCounts: data.reactionCounts,
        topReactions: data.topReactions,
      });
    } catch {
      toast.error('Failed to react to post');
    }
  };

  const handleVote = async (optionId) => {
    try {
      const { data } = await api.post(`/posts/${post._id}/poll/vote`, { optionId });
      onPostUpdated?.({ ...post, poll: data.poll });
      toast.success('Vote recorded!');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not submit vote'));
    }
  };

  const handleRepost = async () => {
    try {
      const { data } = await api.post(`/posts/${post._id}/repost`);
      onPostUpdated?.({
        ...post,
        isReposted: data.reposted,
        repostsCount: data.repostsCount,
      });
      toast.success(data.reposted ? 'Reposted to your profile!' : 'Repost removed');
    } catch {
      toast.error('Could not repost');
    }
  };

  const handlePin = async () => {
    setMenuOpen(false);
    try {
      const { data } = await api.post(`/posts/${post._id}/pin`);
      onPostUpdated?.({ ...post, isPinned: data.pinned });
      toast.success(data.pinned ? 'Post pinned to your profile!' : 'Post unpinned');
    } catch {
      toast.error('Could not pin post');
    }
  };

  const handleSave = async () => {
    try {
      const { data } = await api.post(`/posts/${post._id}/save`);
      onPostUpdated?.({ ...post, isSaved: data.saved });
      toast.success(data.saved ? 'Saved to bookmarks' : 'Removed from bookmarks');
    } catch {
      toast.error('Could not save post');
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/post/${post._id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Post link copied!');
    } catch {
      toast.error('Could not copy link');
    }
  };

  const handleSaveEdit = async () => {
    try {
      const { data } = await api.put(`/posts/${post._id}`, { content: editContent });
      onPostUpdated?.(data.post);
      setIsEditing(false);
      toast.success('Post updated');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update post'));
    }
  };

  const handleRequestDelete = () => {
    setMenuOpen(false);
    setConfirmDelete(true);
  };

  const handleDeleteConfirmed = async () => {
    setDeleting(true);
    try {
      await api.delete(`/posts/${post._id}`);
      onPostDeleted?.(post._id);
      toast.success('Post deleted');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to delete post'));
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <article className="card p-4 sm:p-5 transition hover:border-slate-300 dark:hover:border-slate-700">
      {post.isPinned && (
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-brand-600 dark:text-brand-400 mb-2.5">
          <Pin className="w-3.5 h-3.5" /> Pinned post
        </div>
      )}

      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link to={`/profile/${post.author?.username}`}>
            <Avatar user={post.author} size="md" showOnline />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Link
                to={`/profile/${post.author?.username}`}
                className="font-semibold text-sm text-slate-900 dark:text-slate-100 hover:text-brand-600 dark:hover:text-brand-400 truncate"
              >
                {post.author?.name}
              </Link>
              {post.author?.verified && (
                <BadgeCheck className="w-4 h-4 text-brand-500 shrink-0" />
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>@{post.author?.username}</span>
              <span>·</span>
              <Link to={`/post/${post._id}`} className="hover:underline">
                {timeAgo(post.createdAt)}
              </Link>
            </div>
          </div>
        </div>

        <div className="relative">
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition"
            aria-label="Post options"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 mt-1 w-40 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1 z-20">
              {isOwner ? (
                <>
                  <button
                    onClick={handlePin}
                    className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                  >
                    <Pin className="w-3.5 h-3.5" />
                    {post.isPinned ? 'Unpin post' : 'Pin to profile'}
                  </button>
                  <button
                    onClick={() => {
                      setEditContent(post.content || '');
                      setIsEditing(true);
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit post
                  </button>
                  <button
                    onClick={handleRequestDelete}
                    className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete post
                  </button>
                </>
              ) : (
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    setReportOpen(true);
                  }}
                  className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Flag className="w-3.5 h-3.5" />
                  Report post
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Content */}
      {isEditing ? (
        <div className="mt-3 space-y-2">
          <textarea
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            rows={3}
            className="input-field resize-none"
          />
          <div className="flex justify-end gap-2">
            <button onClick={() => setIsEditing(false)} className="btn-secondary py-1.5 px-3 text-xs">
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
            <button onClick={handleSaveEdit} className="btn-primary py-1.5 px-3 text-xs">
              <Check className="w-3.5 h-3.5" /> Save
            </button>
          </div>
        </div>
      ) : (
        post.content && (
          <p className="mt-3 text-[15px] leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
            {renderRichText(post.content)}
          </p>
        )
      )}

      {/* Interactive Poll */}
      {post.poll && post.poll.options?.length > 0 && (
        <div className="mt-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
          {post.poll.question && (
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {post.poll.question}
            </p>
          )}
          <div className="space-y-2">
            {post.poll.options.map((opt) => {
              const total = post.poll.totalVotes || 0;
              const pct = total > 0 ? Math.round((opt.votesCount / total) * 100) : 0;
              const isSelected = post.poll.userVotedOptionId === opt._id?.toString();
              const showResults = Boolean(post.poll.userVotedOptionId || post.poll.isExpired);

              return (
                <button
                  key={opt._id}
                  type="button"
                  disabled={post.poll.isExpired}
                  onClick={() => handleVote(opt._id)}
                  className={`relative w-full text-left rounded-xl overflow-hidden border px-3.5 py-2.5 text-xs font-semibold transition ${
                    isSelected
                      ? 'border-brand-500 text-brand-700 dark:text-brand-300'
                      : 'border-slate-200 dark:border-slate-700 hover:border-brand-400 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {showResults && (
                    <div
                      className={`absolute inset-y-0 left-0 transition-all duration-500 ${
                        isSelected
                          ? 'bg-brand-500/20 dark:bg-brand-500/30'
                          : 'bg-slate-200/70 dark:bg-slate-700/60'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  )}
                  <div className="relative flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      {isSelected && <Check className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />}
                      {opt.text}
                    </span>
                    {showResults && <span className="font-bold">{pct}%</span>}
                  </div>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500">
            {totalVotesLabel(post.poll.totalVotes)}{' '}
            {post.poll.isExpired ? '· Poll ended' : post.poll.expiresAt ? `· Ends ${timeAgo(post.poll.expiresAt)}` : ''}
          </p>
        </div>
      )}

      {/* Document Attachments */}
      {post.media?.some((m) => m.type === 'document') && (
        <div className="mt-3 space-y-2">
          {post.media
            .filter((m) => m.type === 'document')
            .map((doc, idx) => (
              <div
                key={`${doc.url}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-950/70 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-semibold truncate">
                      {doc.filename || 'Attached Document'}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {doc.sizeBytes ? `${(doc.sizeBytes / 1024).toFixed(1)} KB` : 'Document'} · Ask AI to explain
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => {
                      setAiInitialTab('study');
                      setAiOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-200/80 dark:bg-slate-700 hover:bg-violet-100 dark:hover:bg-violet-900/60 text-xs font-semibold transition"
                    title="Turn this document into an interactive quiz & flashcards"
                  >
                    <GraduationCap className="w-3.5 h-3.5 text-violet-600 dark:text-cyan-400" /> Quiz
                  </button>
                  <button
                    onClick={() => {
                      setAiInitialTab('chat');
                      setAiOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-cyan-500 text-white text-xs font-semibold hover:opacity-95 transition"
                  >
                    <AiAssistantIcon className="w-3.5 h-3.5" /> Explain
                  </button>
                  <a
                    href={doc.url}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 rounded-lg bg-slate-200/70 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 transition"
                    title="Open / download file"
                  >
                    <Download className="w-4 h-4" />
                  </a>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Image / Video Media */}
      {post.media?.some((m) => m.type !== 'document') && (
        <div
          className={`mt-3 grid gap-2 ${
            post.media.filter((m) => m.type !== 'document').length === 1
              ? 'grid-cols-1'
              : 'grid-cols-2'
          }`}
        >
          {post.media
            .filter((m) => m.type !== 'document')
            .map((item, idx) => (
              <div
                key={`${item.url}-${idx}`}
                onClick={() => setLightboxMedia(item)}
                className={`rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 cursor-pointer group ${
                  post.media.filter((m) => m.type !== 'document').length === 3 && idx === 0
                    ? 'row-span-2'
                    : ''
                }`}
              >
                {item.type === 'video' ? (
                  <video
                    src={item.url}
                    controls
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-h-[460px] object-cover"
                  />
                ) : (
                  <img
                    src={item.url}
                    alt="Post media"
                    loading="lazy"
                    className="w-full h-full max-h-[460px] object-cover group-hover:scale-[1.015] transition duration-300"
                  />
                )}
              </div>
            ))}
        </div>
      )}

      {/* Compact AI Summary Strip */}
      {post.aiAnalysis?.status === 'ready' && post.aiAnalysis.summary && (
        <button
          onClick={() => setAiOpen(true)}
          className="mt-3 w-full text-left rounded-xl bg-gradient-to-r from-violet-50 via-indigo-50/60 to-cyan-50/60 dark:from-violet-950/40 dark:via-indigo-950/30 dark:to-cyan-950/30 border border-violet-200/70 dark:border-violet-800/50 p-2.5 flex items-start gap-2 hover:border-violet-400 transition"
        >
          <AiAssistantIcon className="w-3.5 h-3.5 text-violet-600 dark:text-cyan-400 shrink-0 mt-0.5" />
          <p className="text-xs text-slate-700 dark:text-slate-200 line-clamp-2">
            <span className="font-bold text-brand-700 dark:text-brand-300">AI Summary:</span>{' '}
            {post.aiAnalysis.summary}
          </p>
        </button>
      )}

      {/* Top Reactions Summary */}
      {post.topReactions?.length > 0 && (
        <div className="flex items-center gap-1.5 mt-3 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex -space-x-1">
            {post.topReactions.map((r) => (
              <span key={r.type} className="text-sm leading-none">
                {REACTION_MAP[r.type]?.emoji || '❤️'}
              </span>
            ))}
          </div>
          <span>{formatCount(post.likesCount || 0)}</span>
        </div>
      )}

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-y-1.5 gap-x-1 pt-3 mt-2.5 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
          {/* React button + hover picker */}
          <div
            className="relative"
            onMouseEnter={() => setShowReactions(true)}
            onMouseLeave={() => setShowReactions(false)}
          >
            {showReactions && (
              <div className="absolute bottom-full left-0 pb-2 z-20 max-w-[calc(100vw-2rem)]">
                <div className="flex items-center gap-0.5 sm:gap-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full px-2 py-1.5 shadow-xl">
                  {REACTIONS.map((r) => (
                    <button
                      key={r.type}
                      type="button"
                      title={r.label}
                      onClick={() => handleReact(r.type)}
                      className="text-xl hover:scale-125 transition-transform px-1"
                    >
                      {r.emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <button
              onClick={() => handleReact(activeReaction?.type || 'love')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                post.isLiked
                  ? 'text-rose-500 bg-rose-50 dark:bg-rose-950/40'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/30'
              }`}
            >
              {activeReaction ? (
                <span className={`text-sm leading-none ${heartAnim ? 'animate-pop' : ''}`}>
                  {activeReaction.emoji}
                </span>
              ) : (
                <Heart className={`w-4 h-4 ${heartAnim ? 'animate-pop' : ''}`} />
              )}
              <span>{formatCount(post.likesCount || 0)}</span>
            </button>
          </div>

          <button
            onClick={() => setShowComments((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              showComments
                ? 'text-brand-600 bg-brand-50 dark:text-brand-400 dark:bg-brand-950/40'
                : 'text-slate-600 dark:text-slate-300 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-brand-950/30'
            }`}
          >
            <MessageCircle className="w-4 h-4" />
            <span>{formatCount(post.commentsCount || 0)}</span>
          </button>

          <button
            onClick={handleRepost}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              post.isReposted
                ? 'text-emerald-600 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/40'
                : 'text-slate-600 dark:text-slate-300 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-950/30'
            }`}
            aria-label="Repost"
          >
            <Repeat2 className="w-4 h-4" />
            <span>{formatCount(post.repostsCount || 0)}</span>
          </button>

          <button
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            aria-label="Share post"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setAiOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-violet-600 dark:text-cyan-400 bg-violet-50/80 hover:bg-violet-100 dark:bg-violet-950/50 dark:hover:bg-violet-900/50 transition"
            title="Ask AI Assistant about this post & attached files"
            aria-label="Ask AI Assistant"
          >
            <AiAssistantIcon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Ask AI</span>
          </button>

          <button
            onClick={handleSave}
            className={`p-2 rounded-xl transition ${
              post.isSaved
                ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            aria-label="Bookmark post"
          >
            <Bookmark className={`w-4 h-4 ${post.isSaved ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Inline Delete Confirmation (no browser alert popup) */}
      {confirmDelete && (
        <div className="mt-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
            Delete this post permanently? This cannot be undone.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setConfirmDelete(false)}
              className="px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDeleteConfirmed}
              className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white transition disabled:opacity-60"
            >
              {deleting ? 'Deleting...' : 'Delete'}
            </button>
          </div>
        </div>
      )}

      {/* Comments */}
      {showComments && (
        <CommentSection
          postId={post._id}
          postAuthorId={post.author?._id}
          onCountChange={(count) => onPostUpdated?.({ ...post, commentsCount: count })}
        />
      )}

      <MediaLightbox media={lightboxMedia} onClose={() => setLightboxMedia(null)} />
      {reportOpen && (
        <ReportModal
          targetType="post"
          targetId={post._id}
          onClose={() => setReportOpen(false)}
        />
      )}
      {aiOpen && (
        <AiAssistantModal
          post={post}
          initialTab={aiInitialTab}
          onClose={() => {
            setAiOpen(false);
            setAiInitialTab('chat');
          }}
          onAnalysisUpdated={(aiAnalysis) => onPostUpdated?.({ ...post, aiAnalysis })}
        />
      )}
    </article>
  );
}

function totalVotesLabel(n = 0) {
  return `${n} ${n === 1 ? 'vote' : 'votes'}`;
}
