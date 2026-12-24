export default function LoadingSpinner({ label = 'Loading...', fullScreen = false }) {
  const content = (
    <div className="flex flex-col items-center justify-center gap-3 py-10 text-slate-500 dark:text-slate-400">
      <div className="w-8 h-8 rounded-full border-4 border-brand-200 dark:border-brand-900 border-t-brand-600 animate-spin" />
      {label && <p className="text-sm font-medium">{label}</p>}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        {content}
      </div>
    );
  }
  return content;
}
