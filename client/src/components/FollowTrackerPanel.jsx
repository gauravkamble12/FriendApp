import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  UserPlus,
  UserMinus,
  Users,
  Trash2,
  Clock,
  BadgeCheck,
  RefreshCw,
} from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import Avatar from './Avatar';
import LoadingSpinner from './LoadingSpinner';
import { timeAgo } from '../utils/format';

export default function FollowTrackerPanel() {
  const { refreshUser } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('timeline'); // timeline | not_following_back | fans | mutuals
  const [eventFilter, setEventFilter] = useState('all'); // all | followed | unfollowed
  const [confirmClear, setConfirmClear] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = eventFilter === 'all' ? '' : `?action=${eventFilter}`;
      const res = await api.get(`/users/me/follow-activity${qs}`);
      setData(res.data);
    } catch {
      toast.error('Could not load follow tracker.');
    } finally {
      setLoading(false);
    }
  }, [eventFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleToggleFollow = async (targetUser) => {
    try {
      const res = await api.post(`/users/${targetUser._id}/follow`);
      toast.success(
        res.data.requested
          ? `Follow request sent to @${targetUser.username}`
          : res.data.following
            ? `Following @${targetUser.username}`
            : `Unfollowed @${targetUser.username}`
      );
      refreshUser();
      load();
    } catch {
      toast.error('Could not update follow status.');
    }
  };

  const handleClearHistory = async () => {
    try {
      await api.delete('/users/me/follow-activity');
      setConfirmClear(false);
      toast.success('Follow history cleared.');
      load();
    } catch {
      toast.error('Could not clear history.');
    }
  };

  if (loading && !data) {
    return <LoadingSpinner label="Loading follower tracker..." />;
  }

  const stats = data?.stats || {
    mutualCount: 0,
    notFollowingBackCount: 0,
    gained30d: 0,
    lost30d: 0,
    fansCount: 0,
  };

  const renderUserList = (users, buttonLabel, isFollowingState) => {
    if (!users || users.length === 0) {
      return (
        <p className="text-xs text-slate-500 text-center py-8">
          Nothing to show in this list right now.
        </p>
      );
    }
    return (
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {users.map((u) => (
          <div key={u._id} className="py-3 flex items-center justify-between gap-3">
            <Link to={`/profile/${u.username}`} className="flex items-center gap-3 min-w-0 flex-1">
              <Avatar user={u} size="sm" showOnline />
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <p className="text-sm font-semibold truncate">{u.name}</p>
                  {u.verified && <BadgeCheck className="w-3.5 h-3.5 text-brand-500 shrink-0" />}
                </div>
                <p className="text-xs text-slate-400 truncate">@{u.username}</p>
              </div>
            </Link>
            <button
              onClick={() => handleToggleFollow(u)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition ${
                isFollowingState
                  ? 'bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 text-slate-700 dark:text-slate-200'
                  : 'bg-brand-600 hover:bg-brand-700 text-white'
              }`}
            >
              {buttonLabel}
            </button>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="card p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Mutuals</p>
          <p className="text-xl font-extrabold text-brand-600 dark:text-brand-400 mt-0.5">
            {stats.mutualCount}
          </p>
        </div>
        <div className="card p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Not Following Back</p>
          <p className="text-xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
            {stats.notFollowingBackCount}
          </p>
        </div>
        <div className="card p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Followed (30d)</p>
          <p className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
            +{stats.gained30d}
          </p>
        </div>
        <div className="card p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Unfollowed (30d)</p>
          <p className="text-xl font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">
            -{stats.lost30d}
          </p>
        </div>
      </div>

      {/* Main Panel */}
      <div className="card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: 'timeline', label: 'Activity Log' },
              { key: 'not_following_back', label: `Not Back (${stats.notFollowingBackCount})` },
              { key: 'fans', label: `Fans (${stats.fansCount})` },
              { key: 'mutuals', label: `Mutuals (${stats.mutualCount})` },
            ].map((t) => (
              <button
                key={t.key}
                onClick={() => setView(t.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  view === t.key
                    ? 'bg-brand-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            onClick={load}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            title="Refresh tracker"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {view === 'timeline' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {[
                  { key: 'all', label: 'All' },
                  { key: 'followed', label: 'Followed' },
                  { key: 'unfollowed', label: 'Unfollowed' },
                ].map((f) => (
                  <button
                    key={f.key}
                    onClick={() => setEventFilter(f.key)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
                      eventFilter === f.key
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {data?.events?.length > 0 && !confirmClear && (
                <button
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-rose-500 hover:underline"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear log
                </button>
              )}
            </div>

            {confirmClear && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-rose-800 dark:text-rose-200 font-medium">
                  Clear all recorded follow/unfollow timestamps?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setConfirmClear(false)}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleClearHistory}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {!data?.events?.length ? (
              <div className="py-8 text-center space-y-1.5">
                <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  No follow/unfollow activity recorded yet
                </p>
                <p className="text-xs text-slate-400">
                  Every future follow and unfollow on your profile will be saved here with exact date &amp; time.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.events.map((evt) => {
                  const isFollow = evt.action === 'followed';
                  return (
                    <div key={evt._id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <Link
                        to={`/profile/${evt.actor.username}`}
                        className="flex items-center gap-3 min-w-0 flex-1"
                      >
                        <div className="relative">
                          <Avatar user={evt.actor} size="sm" />
                          <span
                            className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center ring-2 ring-white dark:ring-slate-900 ${
                              isFollow
                                ? 'bg-emerald-500 text-white'
                                : 'bg-rose-500 text-white'
                            }`}
                          >
                            {isFollow ? (
                              <UserPlus className="w-2.5 h-2.5" />
                            ) : (
                              <UserMinus className="w-2.5 h-2.5" />
                            )}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm truncate">
                            <span className="font-semibold">{evt.actor.name}</span>{' '}
                            <span
                              className={`text-xs font-semibold ${
                                isFollow
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {isFollow ? 'followed you' : 'unfollowed you'}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                            <Clock className="w-3 h-3 shrink-0" />
                            {format(new Date(evt.createdAt), 'MMM d, yyyy · h:mm a')} ({timeAgo(evt.createdAt)})
                          </p>
                        </div>
                      </Link>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide shrink-0 ${
                          isFollow
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {evt.action}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {view === 'not_following_back' &&
          renderUserList(data?.notFollowingBack, 'Unfollow', true)}

        {view === 'fans' && renderUserList(data?.fans, 'Follow back', false)}

        {view === 'mutuals' && renderUserList(data?.mutuals, 'Following', true)}
      </div>

      <p className="text-[11px] text-slate-400 px-1">
        Private to your account — only you can see your follower &amp; unfollower timestamps.
      </p>
    </div>
  );
}
