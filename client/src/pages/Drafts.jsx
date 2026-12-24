import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FilePenLine,
  Send,
  Trash2,
  Pencil,
  Clock,
  Check,
  X,
  FileText,
  Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import Layout from '../components/Layout';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import { getErrorMessage } from '../utils/format';

function formatTimeLeft(expiresAt) {
  if (!expiresAt) return 'Saved';
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours >= 24) {
    const days = Math.ceil(hours / 24);
    return `Expires in ${days}d`;
  }
  if (hours >= 1) return `Expires in ${hours}h`;
  const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
  return `Expires in ${mins}m`;
}

export default function Drafts() {
  const navigate = useNavigate();
  const [drafts, setDrafts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [editDuration, setEditDuration] = useState(168);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    api
      .get('/posts/drafts')
      .then(({ data }) => setDrafts(data.drafts || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handlePublish = async (draftId) => {
    setBusyId(draftId);
    try {
      await api.post(`/posts/${draftId}/publish`);
      setDrafts((prev) => prev.filter((d) => d._id !== draftId));
      toast.success('Draft published live! 🎉');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not publish draft.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEdit = async (draftId) => {
    setBusyId(draftId);
    try {
      const { data } = await api.put(`/posts/${draftId}`, {
        content: editContent,
        draftDurationHours: editDuration,
      });
      setDrafts((prev) => prev.map((d) => (d._id === draftId ? data.post : d)));
      setEditingId(null);
      toast.success('Draft updated');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not update draft.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteConfirmed = async (draftId) => {
    setBusyId(draftId);
    try {
      await api.delete(`/posts/${draftId}`);
      setDrafts((prev) => prev.filter((d) => d._id !== draftId));
      setConfirmDeleteId(null);
      toast.success('Draft deleted');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not delete draft.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Layout>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <FilePenLine className="w-5 h-5 text-brand-600 dark:text-brand-400" />
            Saved Drafts
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Private half-written posts kept until you publish or they automatically expire.
          </p>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading your drafts..." />
        ) : drafts.length === 0 ? (
          <EmptyState
            icon={FilePenLine}
            title="No drafts saved"
            description="When writing a post on Home, click Draft to save it for 24 hours, 3 days, or 7 days."
            action={
              <button onClick={() => navigate('/')} className="btn-primary">
                Write a post
              </button>
            }
          />
        ) : (
          <div className="space-y-4">
            {drafts.map((draft) => {
              const isEditing = editingId === draft._id;
              const isBusy = busyId === draft._id;

              return (
                <article key={draft._id} className="card p-4 sm:p-5 space-y-3">
                  {/* Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                      <Clock className="w-3.5 h-3.5" />
                      {formatTimeLeft(draft.draftExpiresAt)}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          setEditingId(draft._id);
                          setEditContent(draft.content || '');
                          setEditDuration(168);
                        }}
                        className="btn-secondary py-1.5 px-2.5 text-xs"
                        aria-label="Edit draft"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(draft._id)}
                        className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                        aria-label="Delete draft"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Body */}
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <textarea
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        rows={4}
                        className="input-field resize-none"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-slate-500">Extend expiry:</span>
                          {[
                            { hrs: 24, label: '24h' },
                            { hrs: 72, label: '3d' },
                            { hrs: 168, label: '7d' },
                          ].map((o) => (
                            <button
                              key={o.hrs}
                              type="button"
                              onClick={() => setEditDuration(o.hrs)}
                              className={`px-2 py-1 rounded-lg font-semibold ${
                                editDuration === o.hrs
                                  ? 'bg-brand-600 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {o.label}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setEditingId(null)}
                            className="btn-secondary py-1.5 px-3 text-xs"
                          >
                            <X className="w-3.5 h-3.5" /> Cancel
                          </button>
                          <button
                            disabled={isBusy}
                            onClick={() => handleSaveEdit(draft._id)}
                            className="btn-primary py-1.5 px-3 text-xs"
                          >
                            <Check className="w-3.5 h-3.5" /> Save
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      {draft.content && (
                        <p className="text-[15px] leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                          {draft.content}
                        </p>
                      )}
                      {draft.media?.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {draft.media.map((m, idx) =>
                            m.type === 'document' ? (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium"
                              >
                                <FileText className="w-3.5 h-3.5 text-sky-500" />
                                {m.filename || 'Document'}
                              </span>
                            ) : (
                              <img
                                key={idx}
                                src={m.url}
                                alt="Draft attachment"
                                className="w-20 h-20 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                              />
                            )
                          )}
                        </div>
                      )}
                    </>
                  )}

                  {/* Inline Delete Confirmation */}
                  {confirmDeleteId === draft._id && (
                    <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
                        Delete this draft permanently?
                      </p>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                        >
                          Cancel
                        </button>
                        <button
                          disabled={isBusy}
                          onClick={() => handleDeleteConfirmed(draft._id)}
                          className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                        >
                          {isBusy ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Footer Publish Action */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                    <button
                      disabled={isBusy}
                      onClick={() => handlePublish(draft._id)}
                      className="btn-primary py-2 px-4 text-xs"
                    >
                      {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      Publish Now
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
}
