import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Shield,
  Laptop,
  Lock,
  Trash2,
  CheckCircle2,
  MailWarning,
  Loader2,
  Sun,
  Moon,
  Activity,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import Layout from '../components/Layout';
import FollowTrackerPanel from '../components/FollowTrackerPanel';
import { timeAgo, getErrorMessage } from '../utils/format';

export default function Settings() {
  const { user, setUser, clearAuth, devVerifyUrl, setDevVerifyUrl } = useAuth();
  const { dark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState(searchParams.get('tab') || 'security');
  const [sessions, setSessions] = useState([]);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [savingPw, setSavingPw] = useState(false);
  const [isPrivate, setIsPrivate] = useState(Boolean(user?.isPrivate));
  const [deletePassword, setDeletePassword] = useState('');
  const [confirmAccountDelete, setConfirmAccountDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (tab === 'sessions') {
      api
        .get('/auth/sessions')
        .then(({ data }) => setSessions(data.sessions || []))
        .catch(() => {});
    } else if (tab === 'privacy') {
      api
        .get('/users/blocked')
        .then(({ data }) => setBlockedUsers(data.users || []))
        .catch(() => {});
    }
  }, [tab]);

  const handleUnblock = async (userId) => {
    try {
      await api.post(`/users/${userId}/block`);
      setBlockedUsers((prev) => prev.filter((u) => u._id !== userId));
      toast.success('User unblocked');
    } catch {
      toast.error('Could not unblock user');
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirm) {
      toast.error('New passwords do not match.');
      return;
    }
    setSavingPw(true);
    try {
      const { data } = await api.put('/auth/change-password', {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      setPwForm({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success(data.message);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to change password.'));
    } finally {
      setSavingPw(false);
    }
  };

  const handleRevokeSession = async (sessionId) => {
    try {
      await api.delete(`/auth/sessions/${sessionId}`);
      setSessions((prev) => prev.filter((s) => s._id !== sessionId));
      toast.success('Device session revoked');
    } catch {
      toast.error('Could not revoke session');
    }
  };

  const handleRevokeOthers = async () => {
    try {
      const { data } = await api.delete('/auth/sessions');
      setSessions((prev) => prev.filter((s) => s.isCurrent));
      toast.success(data.message);
    } catch {
      toast.error('Could not revoke sessions');
    }
  };

  const handleTogglePrivacy = async () => {
    const next = !isPrivate;
    setIsPrivate(next);
    try {
      const formData = new FormData();
      formData.append('isPrivate', String(next));
      const { data } = await api.put('/users/profile', formData);
      setUser(data.user);
      toast.success(next ? 'Account set to private' : 'Account set to public');
    } catch {
      setIsPrivate(!next);
      toast.error('Failed to update privacy setting');
    }
  };

  const handleResendVerify = async () => {
    try {
      const { data } = await api.post('/auth/resend-verification');
      if (data.devVerifyUrl) setDevVerifyUrl(data.devVerifyUrl);
      toast.success(data.message);
    } catch {
      toast.error('Failed to resend verification email');
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    if (!confirmAccountDelete) {
      setConfirmAccountDelete(true);
      return;
    }
    setDeleting(true);
    try {
      await api.delete('/auth/account', { data: { password: deletePassword } });
      clearAuth();
      toast.success('Your account has been deleted.');
      navigate('/login', { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not delete account.'));
    } finally {
      setDeleting(false);
      setConfirmAccountDelete(false);
    }
  };

  const tabs = [
    { key: 'security', label: 'Security', icon: Shield },
    { key: 'tracker', label: 'Follower Tracker', icon: Activity },
    { key: 'sessions', label: 'Sessions', icon: Laptop },
    { key: 'privacy', label: 'Privacy & Display', icon: Lock },
  ];

  return (
    <Layout>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Settings</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage authentication, active devices, privacy, and appearance.
          </p>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2">
          {tabs.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
                tab === key
                  ? 'bg-brand-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {tab === 'security' && (
          <div className="space-y-4">
            {/* Email verification card */}
            <div className="card p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {user?.emailVerified ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0" />
                ) : (
                  <MailWarning className="w-6 h-6 text-amber-500 shrink-0" />
                )}
                <div>
                  <p className="text-sm font-bold">{user?.email}</p>
                  <p className="text-xs text-slate-500">
                    {user?.emailVerified ? 'Email verified' : 'Email not verified yet'}
                  </p>
                  {!user?.emailVerified && devVerifyUrl && (
                    <a
                      href={devVerifyUrl}
                      className="text-xs font-semibold text-brand-600 underline"
                    >
                      Verify now (dev link)
                    </a>
                  )}
                </div>
              </div>
              {!user?.emailVerified && (
                <button onClick={handleResendVerify} className="btn-secondary text-xs py-2">
                  Send verification link
                </button>
              )}
            </div>

            {/* Change password */}
            <form onSubmit={handlePasswordChange} className="card p-5 space-y-4">
              <h2 className="text-sm font-bold">Change Password</h2>
              <input
                type="password"
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                placeholder="Current password"
                required
                className="input-field"
              />
              <input
                type="password"
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                placeholder="New password (min 6 characters)"
                minLength={6}
                required
                className="input-field"
              />
              <input
                type="password"
                value={pwForm.confirm}
                onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })}
                placeholder="Confirm new password"
                minLength={6}
                required
                className="input-field"
              />
              <button type="submit" disabled={savingPw} className="btn-primary">
                {savingPw && <Loader2 className="w-4 h-4 animate-spin" />}
                Update Password
              </button>
            </form>

            {/* Danger zone */}
            <form
              onSubmit={handleDeleteAccount}
              className="card p-5 border-rose-200 dark:border-rose-900/60 space-y-3"
            >
              <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
                <Trash2 className="w-4 h-4" />
                <h2 className="text-sm font-bold">Delete Account</h2>
              </div>
              <p className="text-xs text-slate-500">
                Permanently removes your profile, posts, stories, comments, and uploaded media.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Enter password to confirm"
                  required
                  className="input-field"
                />
                <button
                  type="submit"
                  disabled={deleting}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shrink-0 transition"
                >
                  {deleting ? 'Deleting...' : confirmAccountDelete ? 'Confirm delete' : 'Delete forever'}
                </button>
              </div>
              {confirmAccountDelete && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-200">
                  <span>Click &ldquo;Confirm delete&rdquo; again to permanently delete your account.</span>
                  <button
                    type="button"
                    onClick={() => setConfirmAccountDelete(false)}
                    className="font-semibold underline shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </form>
          </div>
        )}

        {tab === 'tracker' && <FollowTrackerPanel />}

        {tab === 'sessions' && (
          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold">Active Devices &amp; Sessions</h2>
                <p className="text-xs text-slate-500">
                  Manage refresh-token sessions signed into your account.
                </p>
              </div>
              {sessions.length > 1 && (
                <button onClick={handleRevokeOthers} className="btn-secondary text-xs py-2">
                  Sign out others
                </button>
              )}
            </div>

            {sessions.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No active sessions found.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {sessions.map((s) => (
                  <div key={s._id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <Laptop className="w-5 h-5 text-brand-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate max-w-sm">
                          {s.userAgent || 'Browser session'}
                          {s.isCurrent && (
                            <span className="ml-2 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 text-[10px]">
                              This device
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          IP: {s.ipAddress || 'local'} · Last active {timeAgo(s.lastUsedAt)}
                        </p>
                      </div>
                    </div>
                    {!s.isCurrent && (
                      <button
                        onClick={() => handleRevokeSession(s._id)}
                        className="text-xs font-semibold text-rose-600 hover:underline shrink-0"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'privacy' && (
          <div className="card p-5 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold">Private Account</h2>
                <p className="text-xs text-slate-500">
                  Only approved followers can see your profile badge as private.
                </p>
              </div>
              <button
                onClick={handleTogglePrivacy}
                className={`w-12 h-7 rounded-full transition relative ${
                  isPrivate ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
                aria-label="Toggle private account"
              >
                <span
                  className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    isPrivate ? 'translate-x-5' : ''
                  }`}
                />
              </button>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div>
                <h2 className="text-sm font-bold">Blocked Users</h2>
                <p className="text-xs text-slate-500">
                  Blocked accounts cannot message you, follow you, or see your posts.
                </p>
              </div>
              {blockedUsers.length === 0 ? (
                <p className="text-xs text-slate-400">You haven&apos;t blocked anyone.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {blockedUsers.map((bu) => (
                    <div key={bu._id} className="py-2 flex items-center justify-between gap-3">
                      <span className="text-sm font-medium">
                        {bu.name} <span className="text-xs text-slate-400">@{bu.username}</span>
                      </span>
                      <button
                        onClick={() => handleUnblock(bu._id)}
                        className="btn-secondary text-xs py-1.5 px-3"
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold">Appearance</h2>
                <p className="text-xs text-slate-500">
                  Currently using {dark ? 'Dark' : 'Light'} mode.
                </p>
              </div>
              <button onClick={toggleTheme} className="btn-secondary text-xs py-2">
                {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
                Switch to {dark ? 'Light' : 'Dark'}
              </button>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
