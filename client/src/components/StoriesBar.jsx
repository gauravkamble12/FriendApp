import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  Eye,
  Trash2,
  ImagePlus,
  Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import Avatar from './Avatar';
import { timeAgo, getErrorMessage } from '../utils/format';

const GRADIENTS = [
  'from-indigo-600 via-purple-600 to-pink-500',
  'from-blue-600 via-cyan-500 to-teal-400',
  'from-rose-500 via-orange-500 to-amber-400',
  'from-emerald-600 via-teal-600 to-cyan-500',
  'from-slate-800 via-slate-700 to-indigo-800',
];

export default function StoriesBar() {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [groups, setGroups] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [activeGroupIdx, setActiveGroupIdx] = useState(null);
  const [activeStoryIdx, setActiveStoryIdx] = useState(0);

  // Create form state
  const [mode, setMode] = useState('text'); // 'text' | 'media'
  const [storyText, setStoryText] = useState('');
  const [gradient, setGradient] = useState(GRADIENTS[0]);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef(null);

  const loadStories = useCallback(() => {
    api
      .get('/stories')
      .then(({ data }) => setGroups(data.storyGroups || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadStories();
  }, [loadStories]);

  useEffect(() => {
    if (!socket) return;
    socket.on('story:created', loadStories);
    return () => socket.off('story:created', loadStories);
  }, [socket, loadStories]);

  const activeGroup = activeGroupIdx !== null ? groups[activeGroupIdx] : null;
  const activeStory = activeGroup ? activeGroup.stories[activeStoryIdx] : null;

  // Mark story viewed
  useEffect(() => {
    if (!activeStory) return;
    api.post(`/stories/${activeStory._id}/view`).catch(() => {});
  }, [activeStory]);

  const closeViewer = () => {
    setActiveGroupIdx(null);
    setActiveStoryIdx(0);
    loadStories();
  };

  const goNext = useCallback(() => {
    if (activeGroupIdx === null) return;
    const grp = groups[activeGroupIdx];
    if (activeStoryIdx + 1 < grp.stories.length) {
      setActiveStoryIdx((i) => i + 1);
    } else if (activeGroupIdx + 1 < groups.length) {
      setActiveGroupIdx((g) => g + 1);
      setActiveStoryIdx(0);
    } else {
      setActiveGroupIdx(null);
      setActiveStoryIdx(0);
      loadStories();
    }
  }, [activeGroupIdx, activeStoryIdx, groups, loadStories]);

  const goPrev = () => {
    if (activeGroupIdx === null) return;
    if (activeStoryIdx > 0) {
      setActiveStoryIdx((i) => i - 1);
    } else if (activeGroupIdx > 0) {
      const prevGrp = groups[activeGroupIdx - 1];
      setActiveGroupIdx((g) => g - 1);
      setActiveStoryIdx(prevGrp.stories.length - 1);
    }
  };

  // Auto-advance timer (6 seconds per image/text story)
  useEffect(() => {
    if (!activeStory || activeStory.type === 'video') return;
    const timer = setTimeout(goNext, 6000);
    return () => clearTimeout(timer);
  }, [activeStory, goNext]);

  const handleCreateStory = async (e) => {
    e.preventDefault();
    if (!storyText.trim() && !file) {
      toast.error('Add a message or pick an image/video.');
      return;
    }
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('text', storyText.trim());
      formData.append('bgGradient', gradient);
      if (file) formData.append('media', file);

      await api.post('/stories', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setStoryText('');
      setFile(null);
      setPreview('');
      setCreateOpen(false);
      loadStories();
      toast.success('Story published (visible for 24h)!');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not publish story.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteStory = async (storyId) => {
    try {
      await api.delete(`/stories/${storyId}`);
      toast.success('Story deleted');
      closeViewer();
    } catch {
      toast.error('Could not delete story');
    }
  };

  return (
    <>
      <div className="card p-3 sm:p-3.5 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-3.5 min-w-max">
          {/* Add Story Button */}
          <button
            onClick={() => setCreateOpen(true)}
            className="flex flex-col items-center gap-1.5 group w-16 shrink-0"
          >
            <div className="relative">
              <Avatar user={user} size="lg" />
              <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-brand-600 text-white flex items-center justify-center ring-2 ring-white dark:ring-slate-900 group-hover:scale-110 transition">
                <Plus className="w-3.5 h-3.5" />
              </span>
            </div>
            <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate w-full text-center">
              Your story
            </span>
          </button>

          {/* Story Rings */}
          {groups.map((grp, idx) => (
            <button
              key={grp.user._id}
              onClick={() => {
                setActiveGroupIdx(idx);
                setActiveStoryIdx(0);
              }}
              className="flex flex-col items-center gap-1.5 w-16 shrink-0 group"
            >
              <div
                className={`p-[2.5px] rounded-full transition group-hover:scale-105 ${
                  grp.hasUnseen
                    ? 'bg-gradient-to-tr from-amber-500 via-pink-500 to-brand-600'
                    : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <div className="rounded-full p-[2px] bg-white dark:bg-slate-900">
                  <Avatar user={grp.user} size="lg" />
                </div>
              </div>
              <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate w-full text-center">
                {grp.user._id === user?._id ? 'You' : grp.user.name.split(' ')[0]}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Create Story Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={handleCreateStory}
            onClick={(e) => e.stopPropagation()}
            className="card w-full max-w-md overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold">Add to your 24h Story</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('text');
                    setFile(null);
                    setPreview('');
                  }}
                  className={`flex-1 py-2 rounded-xl text-xs font-semibold ${
                    mode === 'text' ? 'bg-brand-600 text-white' : 'btn-secondary'
                  }`}
                >
                  Text Story
                </button>
                <button
                  type="button"
                  onClick={() => setMode('media')}
                  className={`flex-1 py-2 rounded-xl text-xs font-semibold ${
                    mode === 'media' ? 'bg-brand-600 text-white' : 'btn-secondary'
                  }`}
                >
                  Photo / Video
                </button>
              </div>

              {/* Preview Box */}
              <div
                className={`h-64 rounded-2xl overflow-hidden flex items-center justify-center p-5 text-center relative bg-gradient-to-br ${gradient}`}
              >
                {preview ? (
                  file?.type?.startsWith('video/') ? (
                    <video src={preview} controls className="w-full h-full object-cover rounded-xl" />
                  ) : (
                    <img src={preview} alt="Story preview" className="w-full h-full object-cover rounded-xl" />
                  )
                ) : (
                  <p className="text-white text-xl font-bold leading-snug break-words">
                    {storyText || 'Share a moment that disappears in 24 hours ✨'}
                  </p>
                )}
              </div>

              {mode === 'text' ? (
                <div className="flex items-center gap-2 justify-center">
                  {GRADIENTS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGradient(g)}
                      className={`w-8 h-8 rounded-full bg-gradient-to-br ${g} ring-2 ${
                        gradient === g ? 'ring-brand-500 scale-110' : 'ring-transparent'
                      } transition`}
                    />
                  ))}
                </div>
              ) : (
                <div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*,video/mp4,video/webm"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setFile(f);
                      setPreview(URL.createObjectURL(f));
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="btn-secondary w-full"
                  >
                    <ImagePlus className="w-4 h-4" />
                    {file ? file.name : 'Choose photo or video'}
                  </button>
                </div>
              )}

              <input
                type="text"
                value={storyText}
                onChange={(e) => setStoryText(e.target.value)}
                maxLength={300}
                placeholder={mode === 'text' ? 'Type your story text...' : 'Optional caption...'}
                className="input-field"
              />

              <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? 'Sharing...' : 'Share Story'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Fullscreen Story Viewer */}
      {activeStory && activeGroup && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-3"
          onClick={closeViewer}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full max-w-sm h-[85vh] max-h-[720px] rounded-3xl overflow-hidden flex flex-col justify-between bg-gradient-to-br ${activeStory.bgGradient || GRADIENTS[0]} shadow-2xl`}
          >
            {/* Background media */}
            {activeStory.mediaUrl &&
              (activeStory.type === 'video' ? (
                <video
                  src={activeStory.mediaUrl}
                  autoPlay
                  controls
                  onEnded={goNext}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <img
                  src={activeStory.mediaUrl}
                  alt="Story"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ))}

            {/* Top gradient overlay & progress bars */}
            <div className="relative z-10 p-3.5 bg-gradient-to-b from-black/70 to-transparent space-y-2.5">
              <div className="flex gap-1">
                {activeGroup.stories.map((s, idx) => (
                  <div key={s._id} className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden">
                    <div
                      className={`h-full bg-white transition-all duration-300 ${
                        idx < activeStoryIdx
                          ? 'w-full'
                          : idx === activeStoryIdx
                            ? 'w-full'
                            : 'w-0'
                      }`}
                    />
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between text-white">
                <div className="flex items-center gap-2.5">
                  <Avatar user={activeGroup.user} size="xs" />
                  <div>
                    <p className="text-xs font-bold leading-tight">{activeGroup.user.name}</p>
                    <p className="text-[10px] text-white/75">{timeAgo(activeStory.createdAt)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {activeGroup.user._id === user?._id && (
                    <button
                      onClick={() => handleDeleteStory(activeStory._id)}
                      className="p-1.5 rounded-full bg-black/40 hover:bg-rose-600 transition"
                      aria-label="Delete story"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={closeViewer}
                    className="p-1.5 rounded-full bg-black/40 hover:bg-black/70 transition"
                    aria-label="Close story"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Center Text */}
            {activeStory.text && activeStory.type === 'text' && (
              <div className="relative z-10 px-6 text-center">
                <p className="text-white text-2xl font-extrabold leading-snug drop-shadow">
                  {activeStory.text}
                </p>
              </div>
            )}

            {/* Navigation Buttons */}
            <button
              onClick={goPrev}
              className="absolute left-2 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-black/30 hover:bg-black/50 text-white"
              aria-label="Previous story"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={goNext}
              className="absolute right-2 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-black/30 hover:bg-black/50 text-white"
              aria-label="Next story"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            {/* Bottom Caption & View Count */}
            <div className="relative z-10 p-4 bg-gradient-to-t from-black/75 to-transparent text-white space-y-2">
              {activeStory.text && activeStory.type !== 'text' && (
                <p className="text-sm font-medium text-center drop-shadow">{activeStory.text}</p>
              )}
              <div className="flex items-center justify-center gap-1.5 text-xs text-white/80">
                <Eye className="w-3.5 h-3.5" />
                <span>{activeStory.viewsCount || 0} views</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
