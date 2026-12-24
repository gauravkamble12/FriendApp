import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  Home,
  Compass,
  Bell,
  MessageCircle,
  User,
  Users,
  Bookmark,
  FilePenLine,
  Settings,
  Moon,
  Sun,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { FriendAppLogo, AiAssistantIcon } from './BrandLogo';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useTheme } from '../context/ThemeContext';
import Avatar from './Avatar';

export function MobileTopBar() {
  const { user, logout } = useAuth();
  const { dark, toggleTheme } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const drawerLinks = [
    { to: '/', icon: Home, label: 'Home' },
    { to: '/explore', icon: Compass, label: 'Explore' },
    { to: '/friends', icon: Users, label: 'Find Friends' },
    { to: '/assistant', icon: AiAssistantIcon, label: 'AI Assistant' },
    { to: '/notifications', icon: Bell, label: 'Notifications' },
    { to: '/messages', icon: MessageCircle, label: 'Messages' },
    { to: '/bookmarks', icon: Bookmark, label: 'Saved Posts' },
    { to: '/drafts', icon: FilePenLine, label: 'Drafts' },
    { to: `/profile/${user?.username}`, icon: User, label: 'My Profile' },
    { to: '/settings', icon: Settings, label: 'Settings' },
  ];

  return (
    <>
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-3 sm:px-4 h-14 w-full bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={() => setDrawerOpen(true)}
            className="p-2 -ml-1 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 shrink-0"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Link to="/" className="flex items-center gap-2 min-w-0">
            <FriendAppLogo className="w-8 h-8 shrink-0 rounded-lg shadow-sm" />
            <span className="text-lg font-extrabold bg-gradient-to-r from-brand-600 to-pink-500 bg-clip-text text-transparent truncate">
              FriendApp
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Link
            to="/assistant"
            className="p-2 rounded-xl text-violet-600 dark:text-cyan-400 hover:bg-violet-50 dark:hover:bg-violet-950/40"
            aria-label="AI Assistant"
            title="AI Assistant"
          >
            <AiAssistantIcon className="w-5 h-5" />
          </Link>
          <button
            onClick={toggleTheme}
            className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
            aria-label="Toggle theme"
          >
            {dark ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Slide-out Mobile Navigation Drawer */}
      {drawerOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[82vw] h-full bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 h-14 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FriendAppLogo className="w-8 h-8 shrink-0 rounded-lg" />
                <span className="font-extrabold text-base">FriendApp</span>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-900"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {user && (
              <Link
                to={`/profile/${user.username}`}
                onClick={() => setDrawerOpen(false)}
                className="flex items-center gap-3 p-4 border-b border-slate-100 dark:border-slate-800"
              >
                <Avatar user={user} size="md" showOnline />
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{user.name}</p>
                  <p className="text-xs text-slate-500 truncate">@{user.username}</p>
                </div>
              </Link>
            )}

            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {drawerLinks.map(({ to, icon: Icon, label }) => (
                <NavLink
                  key={label}
                  to={to}
                  end={to === '/'}
                  onClick={() => setDrawerOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                      isActive
                        ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 font-semibold'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900'
                    }`
                  }
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="truncate">{label}</span>
                </NavLink>
              ))}
            </nav>

            <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
              <button
                onClick={() => {
                  toggleTheme();
                  setDrawerOpen(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900"
              >
                {dark ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
                <span>{dark ? 'Light Mode' : 'Dark Mode'}</span>
              </button>
              <button
                onClick={() => {
                  setDrawerOpen(false);
                  logout();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
              >
                <LogOut className="w-5 h-5" />
                <span>Log out</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function MobileBottomNav() {
  const { user } = useAuth();
  const { unreadNotifications, unreadMessages } = useSocket();

  const items = [
    { to: '/', icon: Home, label: 'Home', end: true },
    { to: '/friends', icon: Users, label: 'Friends' },
    { to: '/notifications', icon: Bell, label: 'Alerts', badge: unreadNotifications },
    { to: '/messages', icon: MessageCircle, label: 'Chat', badge: unreadMessages },
    { to: `/profile/${user?.username}`, icon: User, label: 'Profile' },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 min-h-16 pb-[env(safe-area-inset-bottom)] bg-white/95 dark:bg-slate-950/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 grid grid-cols-5">
      {items.map(({ to, icon: Icon, label, badge, end }) => (
        <NavLink
          key={label}
          to={to}
          end={end}
          className={({ isActive }) =>
            `relative flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] sm:text-[11px] font-medium transition min-w-0 ${
              isActive
                ? 'text-brand-600 dark:text-brand-400'
                : 'text-slate-500 dark:text-slate-400'
            }`
          }
        >
          <div className="relative">
            <Icon className="w-5 h-5" />
            {badge > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                {badge > 9 ? '9+' : badge}
              </span>
            )}
          </div>
          <span className="truncate max-w-full px-1">{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
