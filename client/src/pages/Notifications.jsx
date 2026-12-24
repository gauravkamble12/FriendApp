import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Heart, MessageCircle, UserPlus, CheckCheck, Repeat2, AtSign, Check, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useSocket } from '../context/SocketContext';
import Layout from '../components/Layout';
import Avatar from '../components/Avatar';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import { timeAgo } from '../utils/format';

const ICON_MAP = {
  like: { icon: Heart, color: 'text-rose-500 bg-rose-50 dark:bg-rose-950/50', label: 'liked your post' },
  reaction: { icon: Heart, color: 'text-pink-500 bg-pink-50 dark:bg-pink-950/50', label: 'reacted to your post' },
  comment: {
    icon: MessageCircle,
    color: 'text-brand-500 bg-brand-50 dark:bg-brand-950/50',
    label: 'commented on your post',
  },
  reply: {
    icon: MessageCircle,
    color: 'text-indigo-500 bg-indigo-50 dark:bg-indigo-950/50',
    label: 'replied to your comment',
  },
  comment_like: {
    icon: Heart,
    color: 'text-pink-500 bg-pink-50 dark:bg-pink-950/50',
    label: 'liked your comment',
  },
  repost: {
    icon: Repeat2,
    color: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/50',
    label: 'reposted your post',
  },
  mention: {
    icon: AtSign,
    color: 'text-amber-500 bg-amber-50 dark:bg-amber-950/50',
    label: 'mentioned you in a post',
  },
  follow: {
    icon: UserPlus,
    color: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/50',
    label: 'started following you',
  },
  follow_request: {
    icon: UserPlus,
    color: 'text-brand-500 bg-brand-50 dark:bg-brand-950/50',
    label: 'requested to follow you',
  },
  follow_accepted: {
    icon: CheckCheck,
    color: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/50',
    label: 'accepted your follow request',
  },
};

export default function Notifications() {
  const { socket, setUnreadNotifications } = useSocket();
  const [notifications, setNotifications] = useState([]);
  const [followRequests, setFollowRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.get('/notifications'), api.get('/users/requests')])
      .then(([notifRes, reqRes]) => {
        setNotifications(notifRes.data.notifications || []);
        setUnreadNotifications(notifRes.data.unreadCount || 0);
        setFollowRequests(reqRes.data.requests || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [setUnreadNotifications]);

  const handleAcceptRequest = async (requesterId) => {
    try {
      await api.post(`/users/requests/${requesterId}/accept`);
      setFollowRequests((prev) => prev.filter((r) => r._id !== requesterId));
      toast.success('Follow request accepted!');
    } catch {
      toast.error('Could not accept request');
    }
  };

  const handleDeclineRequest = async (requesterId) => {
    try {
      await api.post(`/users/requests/${requesterId}/decline`);
      setFollowRequests((prev) => prev.filter((r) => r._id !== requesterId));
      toast.success('Follow request declined');
    } catch {
      toast.error('Could not decline request');
    }
  };

  useEffect(() => {
    if (!socket) return;
    const handleNew = (notif) => {
      setNotifications((prev) => [notif, ...prev]);
    };
    socket.on('notification:new', handleNew);
    return () => socket.off('notification:new', handleNew);
  }, [socket]);

  const handleMarkAllRead = async () => {
    try {
      await api.put('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadNotifications(0);
      toast.success('All caught up!');
    } catch {
      toast.error('Failed to update notifications');
    }
  };

  const handleMarkOne = async (id) => {
    try {
      const { data } = await api.put(`/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
      setUnreadNotifications(data.unreadCount);
    } catch {
      // ignore
    }
  };

  const hasUnread = notifications.some((n) => !n.read);

  return (
    <Layout>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Notifications</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Real-time activity on your posts and profile.
            </p>
          </div>
          {hasUnread && (
            <button onClick={handleMarkAllRead} className="btn-secondary text-xs py-2">
              <CheckCheck className="w-4 h-4" />
              Mark all read
            </button>
          )}
        </div>

        {/* Pending Follow Requests */}
        {followRequests.length > 0 && (
          <div className="card p-4 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-brand-500" />
              Follow Requests ({followRequests.length})
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {followRequests.map((reqUser) => (
                <div key={reqUser._id} className="py-2.5 flex items-center justify-between gap-3">
                  <Link
                    to={`/profile/${reqUser.username}`}
                    className="flex items-center gap-3 min-w-0"
                  >
                    <Avatar user={reqUser} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{reqUser.name}</p>
                      <p className="text-xs text-slate-400 truncate">@{reqUser.username}</p>
                    </div>
                  </Link>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleAcceptRequest(reqUser._id)}
                      className="btn-primary py-1.5 px-3 text-xs"
                    >
                      <Check className="w-3.5 h-3.5" /> Accept
                    </button>
                    <button
                      onClick={() => handleDeclineRequest(reqUser._id)}
                      className="btn-secondary py-1.5 px-2.5 text-xs"
                      aria-label="Decline"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {loading ? (
          <LoadingSpinner label="Loading notifications..." />
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="No notifications yet"
            description="When someone likes, comments, or follows you, you'll see it here live."
          />
        ) : (
          <div className="card divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {notifications.map((n) => {
              const meta = ICON_MAP[n.type] || ICON_MAP.like;
              const Icon = meta.icon;
              const targetLink = n.post
                ? `/post/${n.post._id || n.post}`
                : `/profile/${n.sender?.username}`;

              return (
                <Link
                  key={n._id}
                  to={targetLink}
                  onClick={() => !n.read && handleMarkOne(n._id)}
                  className={`flex items-start gap-3.5 p-4 transition hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                    !n.read ? 'bg-brand-50/40 dark:bg-brand-950/20' : ''
                  }`}
                >
                  <div className="relative">
                    <Avatar user={n.sender} size="md" />
                    <span
                      className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center ring-2 ring-white dark:ring-slate-900 ${meta.color}`}
                    >
                      <Icon className="w-3 h-3" />
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-800 dark:text-slate-200">
                      <span className="font-semibold">{n.sender?.name}</span> {meta.label}
                    </p>
                    {n.text && n.type === 'comment' && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 italic">
                        &ldquo;{n.text}&rdquo;
                      </p>
                    )}
                    <p className="text-[11px] text-slate-400 mt-1">{timeAgo(n.createdAt)}</p>
                  </div>
                  {!n.read && (
                    <span className="w-2.5 h-2.5 rounded-full bg-brand-600 mt-2 shrink-0" />
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
}
