import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ImagePlus, Film, FileText, X, Send, Loader2, BarChart2, Plus, Clock, FilePenLine } from 'lucide-react';
import { AiAssistantIcon } from './BrandLogo';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import Avatar from './Avatar';
import EmojiPicker from './EmojiPicker';
import { getErrorMessage } from '../utils/format';

export default function CreatePost({ onPostCreated }) {
  const { user } = useAuth();
  const [content, setContent] = useState('');
  const [files, setFiles] = useState([]);
  const [showPoll, setShowPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [pollDuration, setPollDuration] = useState(24);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftDuration, setDraftDuration] = useState(168); // 7 days default
  const [showDraftOptions, setShowDraftOptions] = useState(false);
  const [aiMenuOpen, setAiMenuOpen] = useState(false);
  const [aiWriting, setAiWriting] = useState(false);
  const fileInputRef = useRef(null);
  const docInputRef = useRef(null);

  const isDocMime = (file) =>
    [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/plain',
      'text/markdown',
      'text/csv',
      'application/json',
    ].includes(file.type) || /\.(pdf|docx|xlsx|xls|txt|md|csv|json)$/i.test(file.name || '');

  const handleAiCompose = async (action) => {
    setAiMenuOpen(false);
    setAiWriting(true);
    try {
      const { data } = await api.post('/ai/compose', { draft: content, action });
      if (data.text) {
        setContent(data.text);
        toast.success('Updated with AI ✨');
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not generate caption.'));
    } finally {
      setAiWriting(false);
    }
  };

  const handleFilesSelected = (e) => {
    const selected = Array.from(e.target.files || []);
    if (!selected.length) return;
    const remaining = 4 - files.length;
    if (remaining <= 0) {
      toast.error('You can attach up to 4 files per post.');
      return;
    }
    const toAdd = selected.slice(0, remaining).map((file) => {
      const isDoc = isDocMime(file);
      return {
        file,
        preview: isDoc ? '' : URL.createObjectURL(file),
        type: isDoc ? 'document' : file.type.startsWith('video/') ? 'video' : 'image',
      };
    });
    setFiles((prev) => [...prev, ...toAdd]);
    e.target.value = '';
  };

  const removeFile = (index) => {
    setFiles((prev) => {
      if (prev[index].preview) URL.revokeObjectURL(prev[index].preview);
      return prev.filter((_, i) => i !== index);
    });
  };

  const hasValidPoll =
    showPoll && pollOptions.map((o) => o.trim()).filter(Boolean).length >= 2;

  const submitPost = async (targetStatus = 'published') => {
    if (!content.trim() && files.length === 0 && !hasValidPoll) {
      toast.error('Write something, attach media, or add at least 2 poll options.');
      return;
    }

    const isDraft = targetStatus === 'draft';
    if (isDraft) setSavingDraft(true);
    else setSubmitting(true);
    setUploadProgress(0);
    setShowDraftOptions(false);

    try {
      const formData = new FormData();
      formData.append('content', content.trim());
      formData.append('status', targetStatus);
      if (isDraft) {
        formData.append('draftDurationHours', String(draftDuration));
      }
      files.forEach((item) => formData.append('media', item.file));
      if (hasValidPoll) {
        formData.append(
          'poll',
          JSON.stringify({
            question: pollQuestion.trim(),
            options: pollOptions.map((o) => o.trim()).filter(Boolean),
            durationHours: Number(pollDuration) || 24,
          })
        );
      }

      const { data } = await api.post('/posts', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setUploadProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      });

      files.forEach((item) => {
        if (item.preview) URL.revokeObjectURL(item.preview);
      });
      setContent('');
      setFiles([]);
      setShowPoll(false);
      setPollQuestion('');
      setPollOptions(['', '']);

      if (isDraft) {
        const label = draftDuration === 24 ? '24 hours' : draftDuration === 72 ? '3 days' : '7 days';
        toast.success(`Saved to Drafts (kept for ${label})!`);
      } else {
        toast.success('Post shared!');
        onPostCreated?.(data.post);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, isDraft ? 'Failed to save draft.' : 'Failed to create post.'));
    } finally {
      setSubmitting(false);
      setSavingDraft(false);
      setUploadProgress(0);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitPost('published');
  };

  return (
    <form onSubmit={handleSubmit} className="card p-4 sm:p-5">
      <div className="flex gap-3">
        <Avatar user={user} size="md" />
        <div className="flex-1 min-w-0">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={`What's on your mind, ${user?.name?.split(' ')[0] || 'friend'}? Tag @friends or #topics...`}
            rows={3}
            maxLength={2000}
            className="w-full resize-none bg-transparent text-sm sm:text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none leading-relaxed"
          />

          {/* Poll Builder */}
          {showPoll && (
            <div className="mt-2 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-brand-600 dark:text-brand-400 flex items-center gap-1.5">
                  <BarChart2 className="w-3.5 h-3.5" /> Interactive Poll
                </span>
                <button
                  type="button"
                  onClick={() => setShowPoll(false)}
                  className="text-xs text-slate-400 hover:text-rose-500"
                >
                  Remove
                </button>
              </div>
              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="Ask a question (optional)"
                maxLength={200}
                className="input-field py-2 text-xs"
              />
              <div className="space-y-2">
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) =>
                        setPollOptions((prev) =>
                          prev.map((o, i) => (i === idx ? e.target.value : o))
                        )
                      }
                      placeholder={`Option ${idx + 1}`}
                      maxLength={100}
                      className="input-field py-2 text-xs"
                    />
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 text-slate-400 hover:text-rose-500"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1">
                {pollOptions.length < 4 ? (
                  <button
                    type="button"
                    onClick={() => setPollOptions((prev) => [...prev, ''])}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add option
                  </button>
                ) : (
                  <span />
                )}
                <select
                  value={pollDuration}
                  onChange={(e) => setPollDuration(e.target.value)}
                  className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs"
                >
                  <option value={6}>6 hours</option>
                  <option value={24}>1 day</option>
                  <option value={72}>3 days</option>
                  <option value={168}>7 days</option>
                </select>
              </div>
            </div>
          )}

          {/* Media & Document Previews */}
          {files.length > 0 && (
            <div className="space-y-2 mt-2">
              {files.some((f) => f.type === 'document') && (
                <div className="space-y-1.5">
                  {files.map(
                    (item, idx) =>
                      item.type === 'document' && (
                        <div
                          key={`${item.file.name}-${idx}`}
                          className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-brand-50/70 dark:bg-brand-950/30 border border-brand-200/80 dark:border-brand-800/70"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileText className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold truncate">{item.file.name}</p>
                              <p className="text-[10px] text-brand-700 dark:text-brand-300 flex items-center gap-1">
                                <AiAssistantIcon className="w-3 h-3" /> AI will auto-analyze &amp; index for RAG Q&amp;A
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFile(idx)}
                            className="p-1 rounded-lg hover:bg-brand-100 dark:hover:bg-brand-900 text-slate-500"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )
                  )}
                </div>
              )}

              {files.some((f) => f.type !== 'document') && (
                <div
                  className={`grid gap-2 ${
                    files.filter((f) => f.type !== 'document').length === 1
                      ? 'grid-cols-1'
                      : 'grid-cols-2'
                  }`}
                >
                  {files.map(
                    (item, idx) =>
                      item.type !== 'document' && (
                        <div
                          key={item.preview}
                          className="relative rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                        >
                          {item.type === 'video' ? (
                            <video
                              src={item.preview}
                              controls
                              className="w-full max-h-64 object-cover"
                            />
                          ) : (
                            <img
                              src={item.preview}
                              alt="Upload preview"
                              className="w-full max-h-64 object-cover"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => removeFile(idx)}
                            className="absolute top-2 right-2 p-1 rounded-full bg-black/65 text-white hover:bg-black/85 transition"
                            aria-label="Remove attachment"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )
                  )}
                </div>
              )}
            </div>
          )}

          {/* Upload Progress Bar */}
          {submitting && uploadProgress > 0 && files.length > 0 && (
            <div className="mt-2 space-y-1">
              <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-brand-600 transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-400">Uploading media... {uploadProgress}%</p>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 mt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-0.5 sm:gap-1 min-w-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/mp4,video/webm,video/quicktime"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-brand-950/60 transition"
              >
                <ImagePlus className="w-4 h-4 text-emerald-500" />
                <span className="hidden sm:inline">Photo</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-brand-950/60 transition"
              >
                <Film className="w-4 h-4 text-pink-500" />
                <span className="hidden sm:inline">Video</span>
              </button>
              <input
                ref={docInputRef}
                type="file"
                accept=".pdf,.docx,.xlsx,.xls,.txt,.md,.csv,.json,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/plain,text/markdown,text/csv,application/json"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-brand-950/60 transition"
                title="Attach PDF, DOCX, XLSX, TXT, MD, CSV, or JSON (AI auto-analyzes)"
              >
                <FileText className="w-4 h-4 text-sky-500" />
                <span className="hidden sm:inline">File</span>
              </button>

              {/* AI Caption & Hashtag Writer */}
              <div className="relative">
                <button
                  type="button"
                  disabled={aiWriting}
                  onClick={() => setAiMenuOpen((o) => !o)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-violet-600 dark:text-cyan-400 bg-violet-50/70 hover:bg-violet-100 dark:bg-violet-950/40 dark:hover:bg-violet-900/50 transition disabled:opacity-60"
                  title="Write or improve caption with AI"
                >
                  {aiWriting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <AiAssistantIcon className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">{aiWriting ? 'Writing...' : 'AI Write'}</span>
                </button>
                {aiMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setAiMenuOpen(false)} />
                    <div className="fixed inset-x-4 bottom-20 mx-auto max-w-[260px] sm:mx-0 sm:max-w-none sm:absolute sm:inset-x-auto sm:bottom-full sm:left-0 sm:mb-2 sm:w-48 card p-1.5 shadow-2xl z-50 space-y-0.5">
                      {[
                        { key: 'polish', label: '✨ Polish draft' },
                        { key: 'expand', label: '📝 Expand idea' },
                        { key: 'casual', label: '😊 Friendly / casual' },
                        { key: 'professional', label: '💼 Professional tone' },
                        { key: 'hashtags', label: '#️⃣ Suggest hashtags' },
                      ].map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => handleAiCompose(opt.key)}
                          className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-brand-50 dark:hover:bg-brand-950/60 hover:text-brand-700 dark:hover:text-brand-300 transition"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowPoll((p) => !p)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                  showPoll
                    ? 'bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-brand-950/60'
                }`}
              >
                <BarChart2 className="w-4 h-4 text-brand-500" />
                <span className="hidden sm:inline">Poll</span>
              </button>
              <EmojiPicker onSelect={(emoji) => setContent((prev) => prev + emoji)} />
            </div>

            <div className="flex items-center gap-1.5 ml-auto shrink-0">
              {/* Save Draft with Expiry selector */}
              <div className="relative">
                <button
                  type="button"
                  disabled={savingDraft || submitting || (!content.trim() && files.length === 0 && !hasValidPoll)}
                  onClick={() => setShowDraftOptions((o) => !o)}
                  className="btn-secondary py-2 px-3 rounded-xl text-xs"
                  title="Save half-written post as a private draft"
                >
                  {savingDraft ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FilePenLine className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">Draft</span>
                </button>
                {showDraftOptions && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowDraftOptions(false)} />
                    <div className="fixed inset-x-4 bottom-20 mx-auto max-w-[260px] sm:mx-0 sm:max-w-none sm:absolute sm:inset-x-auto sm:bottom-full sm:right-0 sm:mb-2 sm:w-56 card p-3 shadow-2xl z-50 space-y-2.5">
                      <p className="text-xs font-bold flex items-center gap-1.5 text-slate-800 dark:text-slate-100">
                        <Clock className="w-3.5 h-3.5 text-brand-500" /> Keep draft for:
                      </p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { hrs: 24, label: '24h' },
                          { hrs: 72, label: '3 days' },
                          { hrs: 168, label: '7 days' },
                        ].map((opt) => (
                          <button
                            key={opt.hrs}
                            type="button"
                            onClick={() => setDraftDuration(opt.hrs)}
                            className={`py-1.5 rounded-lg text-[11px] font-semibold transition ${
                              draftDuration === opt.hrs
                                ? 'bg-brand-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => submitPost('draft')}
                        className="btn-primary w-full py-2 text-xs"
                      >
                        Save as Draft
                      </button>
                      <Link
                        to="/drafts"
                        className="block text-center text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                      >
                        View saved drafts →
                      </Link>
                    </div>
                  </>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || savingDraft || (!content.trim() && files.length === 0 && !hasValidPoll)}
                className="btn-primary py-2 px-3.5 sm:px-4 rounded-xl shrink-0"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Posting...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Post</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
