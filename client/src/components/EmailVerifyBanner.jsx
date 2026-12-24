import { useState } from 'react';
import { MailWarning, X, ExternalLink, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

export default function EmailVerifyBanner() {
  const { user, devVerifyUrl, setDevVerifyUrl } = useAuth();
  const [dismissed, setDismissed] = useState(false);
  const [sending, setSending] = useState(false);

  if (!user || user.emailVerified || dismissed) return null;

  const handleResend = async () => {
    setSending(true);
    try {
      const { data } = await api.post('/auth/resend-verification');
      if (data.devVerifyUrl) setDevVerifyUrl(data.devVerifyUrl);
      toast.success(data.message);
    } catch {
      toast.error('Could not resend verification link.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 p-3.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <MailWarning className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900 dark:text-amber-200">
          <p className="font-semibold">Verify your email address ({user.email})</p>
          <p className="text-amber-700 dark:text-amber-300/80 mt-0.5">
            Verify to unlock full account security and password recovery.
          </p>
          {devVerifyUrl && (
            <a
              href={devVerifyUrl}
              className="inline-flex items-center gap-1 mt-1.5 font-semibold text-brand-700 dark:text-brand-400 underline"
            >
              Click to verify now (dev mode link) <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={handleResend}
          disabled={sending}
          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
        >
          {sending && <Loader2 className="w-3 h-3 animate-spin" />}
          {sending ? 'Sending...' : 'Resend link'}
        </button>
        <button
          onClick={() => setDismissed(true)}
          className="p-1 rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50"
          aria-label="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
