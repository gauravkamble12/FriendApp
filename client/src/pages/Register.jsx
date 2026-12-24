import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, Eye, EyeOff, CheckCircle2, XCircle } from 'lucide-react';
import { FriendAppLogo } from '../components/BrandLogo';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../utils/format';

function getPasswordStrength(pw) {
  let score = 0;
  if (pw.length >= 6) score++;
  if (pw.length >= 10) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^a-zA-Z0-9]/.test(pw)) score++;
  if (score <= 1) return { label: 'Weak', color: 'bg-rose-500', width: '25%' };
  if (score <= 3) return { label: 'Medium', color: 'bg-amber-500', width: '60%' };
  return { label: 'Strong', color: 'bg-emerald-500', width: '100%' };
}

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', username: '', email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState({ checking: false, available: null, reason: '' });

  useEffect(() => {
    const clean = form.username.trim().toLowerCase();
    if (!clean || clean.length < 3) {
      setUsernameStatus({ checking: false, available: null, reason: '' });
      return;
    }

    const timer = setTimeout(async () => {
      setUsernameStatus({ checking: true, available: null, reason: '' });
      try {
        const { data } = await api.get(`/auth/check-username?username=${encodeURIComponent(clean)}`);
        setUsernameStatus({ checking: false, available: data.available, reason: data.reason });
      } catch {
        setUsernameStatus({ checking: false, available: null, reason: '' });
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [form.username]);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (usernameStatus.available === false) {
      toast.error('Please pick an available username.');
      return;
    }
    setSubmitting(true);
    try {
      await register(form);
      toast.success('Account created! Welcome to FriendApp.');
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not create account.'));
    } finally {
      setSubmitting(false);
    }
  };

  const strength = form.password ? getPasswordStrength(form.password) : null;

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-gradient-to-br from-slate-50 via-brand-50/40 to-pink-50/40 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-2">
          <FriendAppLogo className="w-12 h-12 rounded-2xl shadow-lg shadow-brand-500/25" />
          <h1 className="text-2xl font-extrabold bg-gradient-to-r from-brand-600 to-pink-500 bg-clip-text text-transparent">
            Create your FriendApp account
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Real authentication with sessions, email verification &amp; security.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="card p-6 sm:p-8 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Full Name
            </label>
            <input
              name="name"
              type="text"
              value={form.name}
              onChange={handleChange}
              placeholder="Alex Rivera"
              required
              className="input-field"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Username
            </label>
            <div className="relative">
              <input
                name="username"
                type="text"
                value={form.username}
                onChange={handleChange}
                placeholder="alexrivera"
                minLength={3}
                required
                className="input-field pr-9"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                {usernameStatus.checking && (
                  <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
                )}
                {!usernameStatus.checking && usernameStatus.available === true && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                )}
                {!usernameStatus.checking && usernameStatus.available === false && (
                  <XCircle className="w-4 h-4 text-rose-500" />
                )}
              </div>
            </div>
            {usernameStatus.available === true && (
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">
                @{form.username.trim().toLowerCase()} is available!
              </p>
            )}
            {usernameStatus.available === false && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                {usernameStatus.reason || 'Username unavailable.'}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Email Address
            </label>
            <input
              name="email"
              type="email"
              value={form.email}
              onChange={handleChange}
              placeholder="alex@example.com"
              required
              autoComplete="email"
              className="input-field"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                name="password"
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={handleChange}
                placeholder="At least 6 characters"
                minLength={6}
                required
                autoComplete="new-password"
                className="input-field pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {strength && (
              <div className="mt-2 space-y-1">
                <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${strength.color} transition-all duration-300`}
                    style={{ width: strength.width }}
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  Password strength: <span className="font-semibold">{strength.label}</span>
                </p>
              </div>
            )}
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full py-3 mt-2">
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Creating account...
              </>
            ) : (
              'Create Account'
            )}
          </button>

          <p className="text-center text-sm text-slate-500 dark:text-slate-400 pt-2">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
