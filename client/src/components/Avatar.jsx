import { useSocket } from '../context/SocketContext';
import { getInitials } from '../utils/format';

const SIZES = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-24 h-24 text-2xl',
};

export default function Avatar({ user, size = 'md', showOnline = false, className = '' }) {
  const socketCtx = useSocket();
  const isOnline = showOnline && user?._id && socketCtx?.isUserOnline(user._id);
  const sizeClass = SIZES[size] || SIZES.md;

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {user?.avatar ? (
        <img
          src={user.avatar}
          alt={user.name || 'User avatar'}
          className={`${sizeClass} rounded-full object-cover bg-slate-200 dark:bg-slate-700 ring-2 ring-white dark:ring-slate-900`}
        />
      ) : (
        <div
          className={`${sizeClass} rounded-full bg-gradient-to-br from-brand-500 to-pink-500 text-white font-semibold flex items-center justify-center ring-2 ring-white dark:ring-slate-900`}
        >
          {getInitials(user?.name || user?.username || 'U')}
        </div>
      )}
      {isOnline && (
        <span
          title="Online"
          className="absolute bottom-0 right-0 block w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
        />
      )}
    </div>
  );
}
