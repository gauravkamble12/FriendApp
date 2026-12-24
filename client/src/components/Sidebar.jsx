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
} from 'lucide-react';
import { FriendAppLogo, AiAssistantIcon } from './BrandLogo';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useTheme } from '../context/ThemeContext';
import Avatar from './Avatar';

export default function Sidebar() {
  const { user, logout } = useAuth();
  const { unreadNotifications, unreadMessages } = useSocket();
  const { dark, toggleTheme } = useTheme();

  const navItems = [
    { to: '/', icon: Home, label: 'Home', end: true },
    { to: '/explore', icon: Compass, label: 'Explore' },
    { to: '/friends', icon: Users, label: 'Find Friends' },
    { to: '/assistant', icon: AiAssistantIcon, label: 'AI Assistant' },
    {
      to: '/notifications',
      icon: Bell,
      label: 'Notifications',
      badge: unreadNotifications,
    },
    {
      to: '/messages',
      icon: MessageCircle,
      label: 'Messages',
      badge: unreadMessages,
    },
    { to: '/bookmarks', icon: Bookmark, label: 'Saved' },
    { to: '/drafts', icon: FilePenLine, label: 'Drafts' },
    { to: `/profile/${user?.username}`, icon: User, label: 'Profile' },
    { to: '/settings', icon: Settings, label: 'Settings' },
  ];

  return (
    <aside className="hidden md:flex flex-col w-20 lg:w-64 shrink-0 sticky top-0 h-screen py-5 px-3 border-r border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-950/80 backdrop-blur">
      {/* Brand */}
      <Link to="/" className="flex items-center gap-3 px-2.5 mb-7 group">
        <FriendAppLogo className="w-10 h-10 shrink-0 shadow-md shadow-brand-500/25 rounded-xl group-hover:scale-105 transition" />
        <div className="hidden lg:block">
          <span className="text-xl font-extrabold tracking-tight bg-gradient-to-r from-brand-600 to-pink-500 bg-clip-text text-transparent">
            FriendApp
          </span>
          <p className="text-[11px] font-medium text-slate-400 -mt-1">Connect live</p>
        </div>
      </Link>

      {/* Navigation */}
      <nav className="flex-1 flex flex-col gap-1.5">
        {navItems.map(({ to, icon: Icon, label, badge, end }) => (
          <NavLink
            key={label}
            to={to}
            end={end}
            className={({ isActive }) =>
              `relative flex items-center gap-3.5 px-3 py-3 rounded-xl font-medium text-sm transition ${
                isActive
                  ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900'
              }`
            }
          >
            <div className="relative">
              <Icon className="w-5 h-5" />
              {badge > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {badge > 99 ? '99+' : badge}
                </span>
              )}
            </div>
            <span className="hidden lg:inline">{label}</span>
          </NavLink>
        ))}

        <button
          onClick={toggleTheme}
          className="flex items-center gap-3.5 px-3 py-3 rounded-xl font-medium text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900 transition mt-2"
        >
          {dark ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
          <span className="hidden lg:inline">{dark ? 'Light Mode' : 'Dark Mode'}</span>
        </button>
      </nav>

      {/* User Footer */}
      {user && (
        <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
          <Link
            to={`/profile/${user.username}`}
            className="flex items-center gap-3 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-900 transition"
          >
            <Avatar user={user} size="sm" showOnline />
            <div className="hidden lg:block min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {user.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                @{user.username}
              </p>
            </div>
          </Link>
          <button
            onClick={logout}
            className="w-full flex items-center justify-center lg:justify-start gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 transition"
          >
            <LogOut className="w-5 h-5" />
            <span className="hidden lg:inline">Log out</span>
          </button>
        </div>
      )}
    </aside>
  );
}
