import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, BadgeCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import Avatar from './Avatar';
import LoadingSpinner from './LoadingSpinner';

export default function FollowListModal({ username, type, onClose }) {
  const { user: currentUser, refreshUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get(`/users/${username}/${type}`)
      .then(({ data }) => setUsers(data.users || []))
      .catch(() => toast.error('Could not load users'))
      .finally(() => setLoading(false));
  }, [username, type]);

  const handleToggleFollow = async (targetId) => {
    try {
      const { data } = await api.post(`/users/${targetId}/follow`);
      setUsers((prev) =>
        prev.map((u) => (u._id === targetId ? { ...u, isFollowing: data.following } : u))
      );
      refreshUser();
    } catch {
      toast.error('Could not update follow status');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="card w-full max-w-md max-h-[80vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="font-bold text-base capitalize">{type}</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 space-y-3">
          {loading ? (
            <LoadingSpinner label="Loading..." />
          ) : users.length === 0 ? (
            <p className="text-center text-sm text-slate-500 py-8">No users yet.</p>
          ) : (
            users.map((u) => (
              <div key={u._id} className="flex items-center justify-between gap-3">
                <Link
                  to={`/profile/${u.username}`}
                  onClick={onClose}
                  className="flex items-center gap-3 min-w-0 flex-1"
                >
                  <Avatar user={u} size="sm" showOnline />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <p className="text-sm font-semibold truncate">{u.name}</p>
                      {u.verified && <BadgeCheck className="w-3.5 h-3.5 text-brand-500 shrink-0" />}
                    </div>
                    <p className="text-xs text-slate-500 truncate">@{u.username}</p>
                  </div>
                </Link>
                {u._id !== currentUser?._id && (
                  <button
                    onClick={() => handleToggleFollow(u._id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      u.isFollowing
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        : 'bg-brand-600 hover:bg-brand-700 text-white'
                    }`}
                  >
                    {u.isFollowing ? 'Following' : 'Follow'}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
