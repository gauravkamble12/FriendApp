import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, Loader2, Newspaper, FileText, BarChart2, ArrowRight, RefreshCw } from 'lucide-react';
import api from '../api/axios';
import { AiAssistantIcon } from './BrandLogo';
import MarkdownText from './MarkdownText';
import { timeAgo } from '../utils/format';

const WINDOWS = [
  { hours: 24, label: 'Last 24h' },
  { hours: 72, label: '3 days' },
  { hours: 168, label: '7 days' },
];

export default function CatchMeUpModal({ onClose }) {
  const [hours, setHours] = useState(24);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDigest = useCallback(async (h) => {
    setLoading(true);
    try {
      const res = await api.get(`/ai/catch-me-up?hours=${h}`);
      setData(res.data);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDigest(hours);
  }, [hours, loadDigest]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="card w-full max-w-xl max-h-[88dvh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-violet-600/10 via-indigo-500/10 to-cyan-500/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500 text-white flex items-center justify-center shrink-0">
              <AiAssistantIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">Catch Me Up · 30s Digest</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Skip the doomscroll — AI summarizes what you missed
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => loadDigest(hours)}
              disabled={loading}
              className="p-2 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              aria-label="Refresh digest"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              aria-label="Close digest"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Time Window Tabs */}
        <div className="px-5 pt-3 flex gap-1.5">
          {WINDOWS.map((w) => (
            <button
              key={w.hours}
              onClick={() => setHours(w.hours)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                hours === w.hours
                  ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="py-12 flex flex-col items-center gap-3 text-slate-500">
              <Loader2 className="w-7 h-7 animate-spin text-violet-600" />
              <p className="text-xs font-medium">Summarizing recent feed highlights...</p>
            </div>
          ) : !data ? (
            <p className="text-sm text-rose-500 text-center py-8">
              Could not load your briefing right now.
            </p>
          ) : (
            <>
              {/* Mini Stats */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 text-center">
                  <Newspaper className="w-4 h-4 text-brand-500 mx-auto mb-1" />
                  <p className="text-lg font-extrabold leading-none">{data.stats?.postsCount ?? 0}</p>
                  <p className="text-[10px] text-slate-500 mt-1">Posts</p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 text-center">
                  <FileText className="w-4 h-4 text-sky-500 mx-auto mb-1" />
                  <p className="text-lg font-extrabold leading-none">{data.stats?.docsCount ?? 0}</p>
                  <p className="text-[10px] text-slate-500 mt-1">Files</p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 text-center">
                  <BarChart2 className="w-4 h-4 text-pink-500 mx-auto mb-1" />
                  <p className="text-lg font-extrabold leading-none">{data.stats?.pollsCount ?? 0}</p>
                  <p className="text-[10px] text-slate-500 mt-1">Polls</p>
                </div>
              </div>

              {/* AI Briefing */}
              <div className="rounded-2xl bg-gradient-to-br from-violet-50 via-white to-cyan-50/70 dark:from-violet-950/30 dark:via-slate-900 dark:to-cyan-950/20 border border-violet-200/70 dark:border-violet-800/60 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wide text-violet-600 dark:text-cyan-400 mb-2">
                  AI Briefing
                </p>
                <MarkdownText content={data.briefing} />
              </div>

              {/* Top Highlights */}
              {data.highlights?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    Top Posts to Check Out
                  </p>
                  {data.highlights.map((h) => (
                    <Link
                      key={h._id}
                      to={`/post/${h._id}`}
                      onClick={onClose}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700 transition"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold truncate">
                          @{h.author?.username} ·{' '}
                          <span className="font-normal text-slate-400">{timeAgo(h.createdAt)}</span>
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
                          {h.content || (h.hasDoc ? 'Shared a document' : h.hasPoll ? 'Posted a poll' : 'Shared media')}
                        </p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
