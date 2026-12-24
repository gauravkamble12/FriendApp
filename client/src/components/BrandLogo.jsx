import { useId } from 'react';

/**
 * Exact same FriendApp "F" logo used as the browser tab favicon in index.html.
 */
export function FriendAppLogo({ className = 'w-10 h-10' }) {
  const gradId = useId();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      className={className}
      aria-label="FriendApp logo"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#ec4899" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${gradId})`} />
      <path d="M10 9h12v3.5h-8v3.5h6.5v3.3H14V24h-4V9z" fill="white" />
    </svg>
  );
}

/**
 * Distinct geometric AI Assistant badge icon (robot/neural visor + antenna).
 */
export function AiAssistantIcon({ className = 'w-5 h-5' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 3v3" />
      <circle cx="12" cy="2.5" r="1" fill="currentColor" stroke="none" />
      <rect x="4" y="6" width="16" height="13" rx="4" />
      <circle cx="9.25" cy="12" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="14.75" cy="12" r="1.25" fill="currentColor" stroke="none" />
      <path d="M9.5 15.5h5" />
      <path d="M2 11.5v2" />
      <path d="M22 11.5v2" />
    </svg>
  );
}
