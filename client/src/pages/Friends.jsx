import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  UserPlus,
  Search,
  X,
  Check,
  RotateCcw,
  BadgeCheck,
  Sparkles,
  MapPin,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import Layout from '../components/Layout';
import Avatar from '../components/Avatar';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';

const FILTERS = [
  { key: 'all', label: 'All Suggestions' },
  { key: 'mutual', label: 'Mutual Friends' },
  { key: 'follows_you', label: 'Follows You' },
  { key: 'interests', label: 'Shared Interests' },
];

export default function Friends() {
  const { refreshUser } = useAuth();
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [requests, setRequests] = useState([]);
  const [dismissedCount, setDismissedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);

  const loadData = useCallback(async (activeFilter = filter) => {
    setLoading(true);
    try {
      const [sugRes, reqRes] = await Promise.all([
        api.get(`/users/suggestions?limit=24&filter=${activeFilter}`),
        api.get('/users/requests'),
      ]);
      setSuggestions(sugRes.data.users || []);
      setDismissedCount(sugRes.data.dismissedCount || 0);
      setRequests(reqRes.data.requests || []);
    } catch {
      // handled with empty state
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    if (!query.trim()) {
      loadData(filter);
    }
  }, [filter, query, loadData]);

  const handleSearch = async (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      loadData(filter);
      return;
    }
    setSearching(true);
    try {
      const { data } = await api.get(`/users/search?q=${encodeURIComponent(trimmed)}`);
      setSuggestions(data.users || []);
    } catch {
      toast.error('Search failed');
    } finally {
      setSearching(false);
    }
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
            : 'Updated'
      );
    } catch {
      toast.error('Could not update follow status');
    }
  };

  const handleDismiss = async (targetId) => {
    try {
      await api.post(`/users/suggestions/${targetId}/dismiss`);
      setSuggestions((prev) => prev.filter((u) => u._id !== targetId));
      setDismissedCount((c) => c + 1);
      toast('Suggestion hidden', { icon: '👋' });
    } catch {
      toast.error('Could not dismiss suggestion');
    }
  };

  const handleResetDismissed = async () => {
    try {
      await api.post('/users/suggestions/reset');
      toast.success('Dismissed suggestions restored!');
      loadData(filter);
    } catch {
      toast.error('Could not restore suggestions');
    }
  };

  const handleAcceptRequest = async (requesterId) => {
    try {
      await api.post(`/users/requests/${requesterId}/accept`);
      setRequests((prev) => prev.filter((r) => r._id !== requesterId));
      toast.success('Follow request accepted!');
      refreshUser();
    } catch {
      toast.error('Could not accept request');
    }
  };

  const handleDeclineRequest = async (requesterId) => {
    try {
      await api.post(`/users/requests/${requesterId}/decline`);
      setRequests((prev) => prev.filter((r) => r._id !== requesterId));
      toast.success('Follow request declined');
    } catch {
      toast.error('Could not decline request');
    }
  };

  return (
    <Layout>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <Users className="w-5 h-5 text-brand-600 dark:text-brand-400" />
              Find Friends
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Smart recommendations ranked by mutual friends, shared interests &amp; location.
            </p>
          </div>
          {dismissedCount > 0 && (
            <button onClick={handleResetDismissed} className="btn-secondary text-xs py-2">
              <RotateCcw className="w-3.5 h-3.5" />
              Restore hidden ({dismissedCount})
            </button>
          )}
        </div>

        {/* Search */}
        <form onSubmit={handleSearch} className="flex flex-wrap sm:flex-nowrap gap-2">
          <div className="relative flex-1 min-w-0 basis-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people by name, @username, or bio..."
              className="input-field pl-10 pr-9"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button type="submit" disabled={searching} className="btn-primary">
            Search
          </button>
        </form>

        {/* Incoming Follow Requests */}
        {requests.length > 0 && (
          <section className="card p-4 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-brand-500" />
              Follow Requests ({requests.length})
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {requests.map((r) => (
                <div key={r._id} className="py-2.5 flex items-center justify-between gap-3">
                  <Link
                    to={`/profile/${r.username}`}
                    className="flex items-center gap-3 min-w-0"
                  >
                    <Avatar user={r} size="md" showOnline />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{r.name}</p>
                      <p className="text-xs text-slate-400 truncate">@{r.username}</p>
                    </div>
                  </Link>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleAcceptRequest(r._id)}
                      className="btn-primary py-1.5 px-3 text-xs"
                    >
                      <Check className="w-3.5 h-3.5" /> Accept
                    </button>
                    <button
                      onClick={() => handleDeclineRequest(r._id)}
                      className="btn-secondary py-1.5 px-2.5 text-xs"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Filter Pills */}
        {!query.trim() && (
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                  filter === f.key
                    ? 'bg-brand-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-brand-400'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        {/* Suggestions Grid */}
        {loading || searching ? (
          <LoadingSpinner label="Finding recommended friends..." />
        ) : suggestions.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No friend suggestions right now"
            description={
              filter !== 'all'
                ? 'Try switching to "All Suggestions" to see more people.'
                : 'You are following everyone! Invite more friends or restore hidden suggestions.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {suggestions.map((u) => (
              <div key={u._id} className="card p-4 flex flex-col justify-between gap-3 relative group">
                {!query.trim() && !u.isFollowing && (
                  <button
                    onClick={() => handleDismiss(u._id)}
                    title="Dismiss suggestion"
                    aria-label="Dismiss suggestion"
                    className="absolute top-3 right-3 p-1 rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}

                <div className="space-y-2.5">
                  <Link to={`/profile/${u.username}`} className="flex items-center gap-3 pr-6">
                    <Avatar user={u} size="lg" showOnline />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <h3 className="font-bold text-sm truncate">{u.name}</h3>
                        {u.verified && <BadgeCheck className="w-4 h-4 text-brand-500 shrink-0" />}
                      </div>
                      <p className="text-xs text-slate-500 truncate">@{u.username}</p>
                      {u.location && (
                        <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                          <MapPin className="w-3 h-3 shrink-0" /> {u.location}
                        </p>
                      )}
                    </div>
                  </Link>

                  {u.bio && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {u.bio}
                    </p>
                  )}

                  {/* Recommendation Reasons */}
                  {u.reasons?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {u.reasons.slice(0, 2).map((r, idx) => (
                        <span
                          key={idx}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            r.type === 'mutual'
                              ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                              : r.type === 'follows_you'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : r.type === 'interest'
                                  ? 'bg-pink-50 text-pink-700 dark:bg-pink-950/60 dark:text-pink-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          <Sparkles className="w-2.5 h-2.5" />
                          {r.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] text-slate-400">
                    {u.followersCount ?? 0} followers
                    {u.postsCount ? ` · ${u.postsCount} posts` : ''}
                  </span>
                  <button
                    onClick={() => handleFollow(u)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                      u.isFollowing || u.hasRequestedFollow
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        : 'bg-brand-600 hover:bg-brand-700 text-white'
                    }`}
                  >
                    {u.isFollowing
                      ? 'Following'
                      : u.hasRequestedFollow
                        ? 'Requested'
                        : u.followsYou
                          ? 'Follow back'
                          : 'Follow'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
