import { Link } from 'react-router-dom';
import { Home } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 p-6 text-center">
      <p className="text-7xl font-extrabold bg-gradient-to-r from-brand-600 to-pink-500 bg-clip-text text-transparent">
        404
      </p>
      <h1 className="text-xl font-bold mt-3 text-slate-900 dark:text-slate-100">
        Page not found
      </h1>
      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
        The page you&apos;re looking for doesn&apos;t exist or has been moved.
      </p>
      <Link to="/" className="btn-primary mt-6">
        <Home className="w-4 h-4" />
        Back to Home
      </Link>
    </div>
  );
}
