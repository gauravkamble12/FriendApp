import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, Eye, EyeOff, Zap, Shield, MessageCircle, Smartphone, KeyRound } from 'lucide-react';
import { FriendAppLogo } from '../components/BrandLogo';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../utils/format';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

export default function Login() {
  const { login, loginWithGoogle, sendPhoneOtp, verifyPhoneOtp } = useAuth();
  const navigate = useNavigate();
  const [authTab, setAuthTab] = useState('password'); // 'password' | 'phone'

  // Password login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Mobile OTP login state
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [phoneName, setPhoneName] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);

  // Google button ref
  const googleBtnRef = useRef(null);
  const [googleReady, setGoogleReady] = useState(false);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;

    let cancelled = false;
    const initGoogle = () => {
      if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return false;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (response) => {
          if (!response?.credential) return;
          try {
            await loginWithGoogle(response.credential);
            toast.success('Signed in with Google!');
            navigate('/', { replace: true });
          } catch (err) {
            toast.error(getErrorMessage(err, 'Google sign-in failed.'));
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 360,
        text: 'continue_with',
        shape: 'rectangular',
      });
      setGoogleReady(true);
      return true;
    };

    if (!initGoogle()) {
      const timer = setInterval(() => {
        if (initGoogle()) clearInterval(timer);
      }, 300);
      return () => {
        cancelled = true;
        clearInterval(timer);
      };
    }
    return () => {
      cancelled = true;
    };
  }, [loginWithGoogle, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await login(identifier, password);
      toast.success('Welcome back!');
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Invalid credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setOtpLoading(true);
    setDevOtpHint('');
    try {
      const data = await sendPhoneOtp(phone);
      setOtpSent(true);
      if (data.devOtp) {
        setDevOtpHint(data.devOtp);
        setOtp(data.devOtp);
        toast.success(`Dev OTP generated: ${data.devOtp}`);
      } else {
        toast.success('OTP sent to your mobile number!');
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to send OTP.'));
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setOtpLoading(true);
    try {
      await verifyPhoneOtp({ phone, otp, name: phoneName });
      toast.success('Welcome to FriendApp!');
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Invalid or expired OTP.'));
    } finally {
      setOtpLoading(false);
    }
  };

  const fillDemo = () => {
    setAuthTab('password');
    setIdentifier('aarav@friendapp.dev');
    setPassword('password123');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950">
      {/* Left showcase panel */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-gradient-to-br from-brand-600 via-indigo-600 to-pink-500 text-white p-12 flex-col justify-between">
        <div className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-pink-300/20 blur-2xl" />

        <div className="relative flex items-center gap-3">
          <FriendAppLogo className="w-11 h-11 rounded-2xl shadow-lg ring-2 ring-white/25" />
          <span className="text-2xl font-extrabold tracking-tight">FriendApp</span>
        </div>

        <div className="relative space-y-6 max-w-md">
          <h1 className="text-4xl font-extrabold leading-tight">
            Share moments. React in real time. Stay close.
          </h1>
          <p className="text-indigo-100 text-base leading-relaxed">
            A full-stack MERN social networking platform with instant Socket.IO updates,
            media uploads, comments, likes, live notifications, and direct messaging.
          </p>

          <div className="space-y-3 pt-2">
            {[
              { icon: Zap, text: 'Real-time feed, likes, comments & presence' },
              { icon: MessageCircle, text: 'Instant 1-on-1 chat with typing indicators' },
              { icon: Shield, text: 'JWT authentication with encrypted passwords' },
            ].map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-3 text-sm text-white/90">
                <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <span>{text}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-xs text-indigo-100/80">
          MongoDB · Express · React · Node.js · Tailwind CSS · Socket.IO
        </p>
      </div>

      {/* Right form panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center justify-center gap-2.5">
            <FriendAppLogo className="w-10 h-10 rounded-xl shadow-md shadow-brand-500/25" />
            <span className="text-2xl font-extrabold bg-gradient-to-r from-brand-600 to-pink-500 bg-clip-text text-transparent">
              FriendApp
            </span>
          </div>

          <div className="card p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                Sign in to your account
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Welcome back! Enter your details below.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => setAuthTab('password')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  authTab === 'password'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" /> Password
              </button>
              <button
                type="button"
                onClick={() => setAuthTab('phone')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  authTab === 'phone'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" /> Mobile OTP
              </button>
            </div>

            {authTab === 'password' ? (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Email, Username, or Mobile
                  </label>
                  <input
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="aarav@friendapp.dev or +919876543210"
                    required
                    autoComplete="username"
                    className="input-field"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Password
                    </label>
                    <Link
                      to="/forgot-password"
                      className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      required
                      autoComplete="current-password"
                      className="input-field pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Signing in...
                    </>
                  ) : (
                    'Sign In'
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={otpSent ? handleVerifyOtp : handleSendOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    required
                    disabled={otpSent}
                    className="input-field disabled:opacity-60"
                  />
                </div>

                {otpSent && (
                  <>
                    {devOtpHint && (
                      <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                        Dev OTP (SMS not configured): <span className="font-bold">{devOtpHint}</span>
                      </div>
                    )}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                          6-Digit OTP
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setOtpSent(false);
                            setOtp('');
                            setDevOtpHint('');
                          }}
                          className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline"
                        >
                          Change number
                        </button>
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                        placeholder="123456"
                        required
                        className="input-field tracking-widest font-semibold text-center"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                        Display Name (for new accounts)
                      </label>
                      <input
                        type="text"
                        value={phoneName}
                        onChange={(e) => setPhoneName(e.target.value)}
                        placeholder="Your name (optional)"
                        className="input-field"
                      />
                    </div>
                  </>
                )}

                <button type="submit" disabled={otpLoading} className="btn-primary w-full py-3">
                  {otpLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />{' '}
                      {otpSent ? 'Verifying...' : 'Sending OTP...'}
                    </>
                  ) : otpSent ? (
                    'Verify & Sign In'
                  ) : (
                    'Send OTP'
                  )}
                </button>
              </form>
            )}

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
              <span className="mx-3 text-xs font-medium text-slate-400">or continue with</span>
              <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
            </div>

            {GOOGLE_CLIENT_ID ? (
              <div className="flex flex-col items-center">
                <div ref={googleBtnRef} className="w-full flex justify-center min-h-[42px]" />
                {!googleReady && (
                  <span className="text-xs text-slate-400 mt-1">Loading Google Sign-In...</span>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() =>
                  toast.error(
                    'Google Sign-In requires VITE_GOOGLE_CLIENT_ID in Vercel and GOOGLE_CLIENT_ID in Render.'
                  )
                }
                className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                Continue with Google
              </button>
            )}

            <button
              type="button"
              onClick={fillDemo}
              className="btn-secondary w-full text-xs py-2.5"
            >
              Fill Demo Account (after running seed script)
            </button>

            <p className="text-center text-sm text-slate-500 dark:text-slate-400">
              Don&apos;t have an account?{' '}
              <Link
                to="/register"
                className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                Create one
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
