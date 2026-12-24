import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

export default function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const { refreshUser, setDevVerifyUrl } = useAuth();
  const token = searchParams.get('token') || '';
  const [status, setStatus] = useState('loading'); // loading | success | error
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Verification token is missing.');
      return;
    }

    api
      .post('/auth/verify-email', { token })
      .then(({ data }) => {
        setStatus('success');
        setMessage(data.message);
        setDevVerifyUrl('');
        refreshUser();
      })
      .catch((err) => {
        setStatus('error');
        setMessage(err?.response?.data?.message || 'Verification link is invalid or expired.');
      });
  }, [token, refreshUser, setDevVerifyUrl]);

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950">
      <div className="card p-8 max-w-md w-full text-center space-y-4">
        {status === 'loading' && (
          <>
            <Loader2 className="w-10 h-10 animate-spin text-brand-600 mx-auto" />
            <h1 className="text-lg font-bold">Verifying your email...</h1>
          </>
        )}
        {status === 'success' && (
          <>
            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
            <h1 className="text-xl font-bold">Email Verified!</h1>
            <p className="text-sm text-slate-500">{message}</p>
            <Link to="/" className="btn-primary inline-flex">
              Go to FriendApp
            </Link>
          </>
        )}
        {status === 'error' && (
          <>
            <XCircle className="w-12 h-12 text-rose-500 mx-auto" />
            <h1 className="text-xl font-bold">Verification Failed</h1>
            <p className="text-sm text-slate-500">{message}</p>
            <Link to="/" className="btn-secondary inline-flex">
              Back to Home
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
