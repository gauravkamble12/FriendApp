import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, TrendingUp, Users, BadgeCheck, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import Avatar from './Avatar';

export default function RightPanel() {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const { onlineUsers } = useSocket();
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [hashtags, setHashtags] = useState([]);

  useEffect(() => {
    api
      .get('/users/suggestions?limit=5')
      .then(({ data }) => setSuggestions(data.users || []))
      .catch(() => {});

    api
      .get('/posts/trending/hashtags')
      .then(({ data }) => setHashtags(data.tags || []))
      .catch(() => {});
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    navigate(`/explore?q=${encodeURIComponent(trimmed)}`);
  };

  const handleFollow = async (targetUser) => {
    try {
      const { data } = await api.post(`/users/${targetUser._id}/follow`);
      setSuggestions((prev) =>
        prev.map((u) =>
          u._id === targetUser._id
            ? { ...u, isFollowing: data.following, hasRequestedFollow: data.requested }
            : u
        )
      );
      refreshUser();
      toast.success(
        data.requested
          ? `Follow request sent to @${targetUser.username}`
          : data.following
            ? `Following @${targetUser.username}`
            : 'Unfollowed'
      );
    } catch {
      toast.error('Could not update follow status');
    }
  };

  const handleDismiss = async (targetId) => {
    try {
      await api.post(`/users/suggestions/${targetId}/dismiss`);
      setSuggestions((prev) => prev.filter((u) => u._id !== targetId));
    } catch {
      // ignore
    }
  };

  return (
    <aside className="hidden xl:flex flex-col gap-5 w-80 shrink-0 sticky top-0 h-screen overflow-y-auto py-5 px-4">
      {/* Search */}
      <form onSubmit={handleSearch} className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search friends, posts, #tags..."
          className="input-field pl-10 rounded-full"
        />
      </form>

      {/* Live Status */}
      <div className="card p-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
          </span>
          <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Live connected
          </span>
        </div>
        <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 rounded-full">
          {onlineUsers.length} online
        </span>
      </div>

      {/* Smart Friend Suggestions */}
      <div className="card p-4">
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-brand-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Suggested Friends
            </h3>
          </div>
          <Link
            to="/friends"
            className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline"
          >
            See all
          </Link>
        </div>
        {suggestions.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            You&apos;re all caught up! Check <Link to="/friends" className="text-brand-600 underline">Find Friends</Link> for more.
          </p>
        ) : (
          <div className="space-y-3">
            {suggestions.map((u) => (
              <div key={u._id} className="flex items-center justify-between gap-2 group">
                <Link
                  to={`/profile/${u.username}`}
                  className="flex items-center gap-2.5 min-w-0 flex-1"
                >
                  <Avatar user={u} size="sm" showOnline />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-brand-600 dark:group-hover:text-brand-400">
                        {u.name}
                      </p>
                      {u.verified && <BadgeCheck className="w-3.5 h-3.5 text-brand-500 shrink-0" />}
                    </div>
                    <p className="text-[11px] text-brand-600 dark:text-brand-400 truncate font-medium">
                      {u.reason || `@${u.username}`}
                    </p>
                  </div>
                </Link>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => handleFollow(u)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                      u.isFollowing || u.hasRequestedFollow
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        : 'bg-brand-600 hover:bg-brand-700 text-white'
                    }`}
                  >
                    {u.isFollowing
                      ? 'Following'
                      : u.hasRequestedFollow
                        ? 'Req.'
                        : u.followsYou
                          ? 'Back'
                          : 'Follow'}
                  </button>
                  <button
                    onClick={() => handleDismiss(u._id)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 opacity-0 group-hover:opacity-100 transition"
                    aria-label="Dismiss suggestion"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Trending Hashtags */}
      <div className="card p-4">
        <div className="flex items-center gap-2 mb-3.5">
          <TrendingUp className="w-4 h-4 text-pink-500" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Trending Topics
          </h3>
        </div>
        {hashtags.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Start a trend with #hashtags in your posts!
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {hashtags.map(({ tag, count }) => (
              <Link
                key={tag}
                to={`/explore?tag=${encodeURIComponent(tag)}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-brand-50 dark:bg-slate-800 dark:hover:bg-brand-950/60 text-xs font-semibold text-slate-700 hover:text-brand-600 dark:text-slate-200 dark:hover:text-brand-300 transition"
              >
                <span>#{tag}</span>
                <span className="text-[10px] text-slate-400 font-normal">{count}</span>
              </Link>
            ))}
          </div>
        )}
      </div>

      <p className="text-[11px] text-slate-400 px-2">
        FriendApp · MERN + Tailwind CSS + Socket.IO + Cloudinary + NVIDIA AI RAG
      </p>
    </aside>
  );
}
