import { useEffect, useRef, useState } from 'react';
import {
  X,
  Send,
  Loader2,
  RefreshCw,
  FileText,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  MessageSquare,
  CheckCircle2,
  XCircle,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { AiAssistantIcon } from './BrandLogo';
import MarkdownText from './MarkdownText';
import { getErrorMessage } from '../utils/format';

const QUICK_PROMPTS = [
  'Explain this simply',
  'Summarize key points',
  'What are the main facts or numbers?',
  'Any action items or takeaways?',
];

export default function AiAssistantModal({
  post,
  onClose,
  onAnalysisUpdated,
  initialTab = 'chat',
}) {
  const [tab, setTab] = useState(initialTab); // 'chat' | 'study'
  const [analysis, setAnalysis] = useState(post.aiAnalysis || { status: 'none' });
  const [engineLabel, setEngineLabel] = useState('RAG AI Assistant');
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [loadingAnalysis, setLoadingAnalysis] = useState(true);
  const [asking, setAsking] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [expandedCite, setExpandedCite] = useState({});

  // Study Mode (Quiz & Flashcards)
  const [quizData, setQuizData] = useState(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const [answers, setAnswers] = useState({});
  const [studyView, setStudyView] = useState('quiz'); // 'quiz' | 'flashcards'
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const endRef = useRef(null);

  useEffect(() => {
    let active = true;
    api
      .get(`/ai/post/${post._id}`)
      .then(({ data }) => {
        if (!active) return;
        setAnalysis(data.aiAnalysis || { status: 'none' });
        setEngineLabel(data.label || 'RAG AI Assistant');
        if (data.aiAnalysis?.status === 'ready') {
          onAnalysisUpdated?.(data.aiAnalysis);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingAnalysis(false);
      });
    return () => {
      active = false;
    };
  }, [post._id, onAnalysisUpdated]);

  useEffect(() => {
    if (tab === 'chat') {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, asking, tab]);

  const generateQuiz = async () => {
    setQuizLoading(true);
    setAnswers({});
    setCardIdx(0);
    setFlipped(false);
    try {
      const { data } = await api.post(`/ai/post/${post._id}/quiz`, { count: 5 });
      setQuizData(data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not generate quiz right now.'));
    } finally {
      setQuizLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'study' && !quizData && !quizLoading) {
      generateQuiz();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const handleAnalyze = async () => {
    setReanalyzing(true);
    try {
      const { data } = await api.post(`/ai/analyze/${post._id}`);
      setAnalysis(data.aiAnalysis || { status: 'none' });
      setEngineLabel(data.label || engineLabel);
      onAnalysisUpdated?.(data.aiAnalysis);
      toast.success('Indexed & analyzed successfully!');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not analyze this post.'));
    } finally {
      setReanalyzing(false);
    }
  };

  const askQuestion = async (promptText) => {
    const q = String(promptText || question).trim();
    if (!q || asking) return;
    setMessages((prev) => [...prev, { role: 'user', content: q }]);
    setQuestion('');
    setAsking(true);

    try {
      const { data } = await api.post(`/ai/post/${post._id}/ask`, {
        question: q,
        history: messages.slice(-4),
      });
      if (data.analysis) {
        setAnalysis(data.analysis);
        onAnalysisUpdated?.(data.analysis);
      }
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.answer,
          citations: data.citations || [],
          engine: data.engine,
        },
      ]);
    } catch (err) {
      toast.error(getErrorMessage(err, 'AI assistant could not answer right now.'));
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'Sorry, something went wrong while analyzing this content.',
          citations: [],
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const docsCount = (post.media || []).filter((m) => m.type === 'document').length;
  const questions = quizData?.questions || [];
  const flashcards = quizData?.flashcards || [];
  const answeredCount = Object.keys(answers).length;
  const correctCount = questions.filter((q, idx) => answers[idx] === q.answerIndex).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="card w-full max-w-2xl h-[90dvh] sm:h-[86dvh] max-h-[760px] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-violet-600/10 via-indigo-500/10 to-cyan-500/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500 text-white flex items-center justify-center shrink-0 shadow-sm">
              <AiAssistantIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate">FriendApp AI · RAG Assistant</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {engineLabel} · Grounded in @{post.author?.username}&apos;s post
                {docsCount > 0 ? ` + ${docsCount} file${docsCount > 1 ? 's' : ''}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={handleAnalyze}
              disabled={reanalyzing}
              title="Re-analyze & re-index content"
              className="p-2 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
            >
              <RefreshCw className={`w-4 h-4 ${reanalyzing ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
              aria-label="Close AI assistant"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-4">
          <button
            onClick={() => setTab('chat')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border-b-2 transition ${
              tab === 'chat'
                ? 'border-violet-600 text-violet-600 dark:text-cyan-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" /> Ask AI Chat
          </button>
          <button
            onClick={() => setTab('study')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border-b-2 transition ${
              tab === 'study'
                ? 'border-violet-600 text-violet-600 dark:text-cyan-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" /> Study Mode (Quiz &amp; Cards)
          </button>
        </div>

        {/* CHAT TAB */}
        {tab === 'chat' ? (
          <>
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-4 space-y-2.5">
                {loadingAnalysis ? (
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-violet-500" />
                    Loading AI analysis...
                  </div>
                ) : analysis?.status === 'ready' ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-violet-600 dark:text-cyan-400">
                        Auto-Summary
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                        {analysis.chunksCount} RAG chunks indexed
                      </span>
                    </div>
                    {analysis.summary && (
                      <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                        {analysis.summary}
                      </p>
                    )}
                    {analysis.keyPoints?.length > 0 && (
                      <ul className="space-y-1 pt-1">
                        {analysis.keyPoints.map((pt, idx) => (
                          <li key={idx} className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
                            <span className="text-violet-500 font-bold">•</span>
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {analysis.topics?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {analysis.topics.map((topic) => (
                          <span
                            key={topic}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                          >
                            {topic}
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-slate-500">
                      This post hasn&apos;t been indexed yet. Ask a question or click analyze.
                    </p>
                    <button
                      onClick={handleAnalyze}
                      disabled={reanalyzing}
                      className="btn-primary py-1.5 px-3 text-xs"
                    >
                      {reanalyzing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Analyze now
                    </button>
                  </div>
                )}
              </div>

              {messages.length === 0 && (
                <div className="flex flex-wrap gap-2">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => askQuestion(prompt)}
                      className="px-3 py-1.5 rounded-full text-xs font-semibold bg-violet-50 hover:bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:hover:bg-violet-900/60 dark:text-cyan-300 transition"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-3">
                {messages.map((msg, idx) => (
                  <div key={idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed break-words ${
                        msg.role === 'user'
                          ? 'bg-brand-600 text-white rounded-br-md whitespace-pre-wrap'
                          : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-bl-md'
                      }`}
                    >
                      {msg.role === 'assistant' ? <MarkdownText content={msg.content} /> : msg.content}
                    </div>

                    {msg.citations?.length > 0 && (
                      <div className="mt-1.5 max-w-[88%]">
                        <button
                          onClick={() => setExpandedCite((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-violet-600"
                        >
                          <FileText className="w-3 h-3" />
                          {msg.citations.length} source {msg.citations.length === 1 ? 'citation' : 'citations'}
                          {expandedCite[idx] ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </button>
                        {expandedCite[idx] && (
                          <div className="mt-1.5 space-y-1.5">
                            {msg.citations.map((cite, cIdx) => (
                              <div
                                key={cIdx}
                                className="rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 p-2.5 text-[11px]"
                              >
                                <p className="font-bold text-violet-600 dark:text-cyan-400">
                                  [{cIdx + 1}] {cite.sourceName} · Chunk #{cite.chunkIndex}
                                </p>
                                <p className="text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                                  &ldquo;{cite.excerpt}&rdquo;
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}

                {asking && (
                  <div className="flex items-center gap-2 text-xs text-slate-500 px-2">
                    <Loader2 className="w-4 h-4 animate-spin text-violet-500" />
                    Searching indexed chunks &amp; generating answer...
                  </div>
                )}
                <div ref={endRef} />
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                askQuestion();
              }}
              className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask anything about this post or file..."
                className="flex-1 min-w-0 rounded-full bg-slate-100 dark:bg-slate-800 px-3.5 sm:px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/30"
              />
              <button
                type="submit"
                disabled={asking || !question.trim()}
                className="p-2.5 rounded-full bg-gradient-to-r from-violet-600 to-cyan-500 text-white disabled:opacity-50 hover:opacity-95 transition shrink-0"
                aria-label="Ask AI"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        ) : (
          /* STUDY MODE TAB (Quiz & Flashcards) */
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {quizLoading ? (
              <div className="py-16 flex flex-col items-center gap-3 text-slate-500">
                <Loader2 className="w-8 h-8 animate-spin text-violet-600" />
                <p className="text-xs font-medium">Turning this post into an interactive quiz &amp; flashcards...</p>
              </div>
            ) : !quizData || (questions.length === 0 && flashcards.length === 0) ? (
              <div className="py-12 text-center space-y-3">
                <GraduationCap className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold">Not enough text to generate a quiz yet.</p>
                <button onClick={generateQuiz} className="btn-primary text-xs">
                  Try again
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => setStudyView('quiz')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                        studyView === 'quiz'
                          ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Quiz ({questions.length})
                    </button>
                    <button
                      onClick={() => setStudyView('flashcards')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                        studyView === 'flashcards'
                          ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Flashcards ({flashcards.length})
                    </button>
                  </div>
                  <button
                    onClick={generateQuiz}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-violet-600 dark:text-cyan-400 hover:underline"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> New quiz
                  </button>
                </div>

                {studyView === 'quiz' ? (
                  <div className="space-y-4">
                    {answeredCount === questions.length && questions.length > 0 && (
                      <div className="rounded-2xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white p-4 flex items-center justify-between">
                        <div>
                          <p className="text-xs opacity-90">Quiz Complete!</p>
                          <p className="text-xl font-extrabold">
                            Score: {correctCount} / {questions.length} (
                            {Math.round((correctCount / questions.length) * 100)}%)
                          </p>
                        </div>
                        <button
                          onClick={() => setAnswers({})}
                          className="px-3 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-xs font-semibold"
                        >
                          Retry
                        </button>
                      </div>
                    )}

                    {questions.map((q, qIdx) => {
                      const picked = answers[qIdx];
                      const hasAnswered = typeof picked === 'number';
                      return (
                        <div
                          key={qIdx}
                          className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-2.5"
                        >
                          <p className="text-sm font-bold leading-snug">
                            {qIdx + 1}. {q.question}
                          </p>
                          <div className="space-y-1.5">
                            {q.options.map((opt, oIdx) => {
                              const isCorrect = oIdx === q.answerIndex;
                              const isPicked = picked === oIdx;
                              let cls =
                                'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-violet-400';
                              if (hasAnswered) {
                                if (isCorrect) {
                                  cls =
                                    'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200';
                                } else if (isPicked) {
                                  cls =
                                    'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200';
                                }
                              }
                              return (
                                <button
                                  key={oIdx}
                                  disabled={hasAnswered}
                                  onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                                  className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 transition ${cls}`}
                                >
                                  <span>{opt}</span>
                                  {hasAnswered && isCorrect && (
                                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                  )}
                                  {hasAnswered && isPicked && !isCorrect && (
                                    <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                          {hasAnswered && (
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 rounded-lg px-3 py-2 border border-slate-200/70 dark:border-slate-700">
                              <span className="font-bold text-violet-600 dark:text-cyan-400">
                                Explanation:
                              </span>{' '}
                              {q.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  /* Flip Flashcards */
                  flashcards.length > 0 && (
                    <div className="space-y-4">
                      <button
                        type="button"
                        onClick={() => setFlipped((f) => !f)}
                        className={`w-full min-h-[220px] rounded-3xl p-6 text-center flex flex-col items-center justify-center gap-3 shadow-lg transition cursor-pointer ${
                          flipped
                            ? 'bg-gradient-to-br from-emerald-600 to-teal-500 text-white'
                            : 'bg-gradient-to-br from-violet-600 to-cyan-500 text-white'
                        }`}
                      >
                        <span className="text-[10px] font-bold uppercase tracking-widest opacity-80">
                          {flipped ? 'Answer · Tap to flip back' : 'Question · Tap to reveal answer'}
                        </span>
                        <p className="text-base sm:text-lg font-bold leading-snug max-w-md">
                          {flipped ? flashcards[cardIdx].back : flashcards[cardIdx].front}
                        </p>
                      </button>

                      <div className="flex items-center justify-between">
                        <button
                          onClick={() => {
                            setCardIdx((i) => (i - 1 + flashcards.length) % flashcards.length);
                            setFlipped(false);
                          }}
                          className="btn-secondary py-2 px-3 text-xs"
                        >
                          <ChevronLeft className="w-4 h-4" /> Prev
                        </button>
                        <span className="text-xs font-semibold text-slate-500">
                          Card {cardIdx + 1} of {flashcards.length}
                        </span>
                        <button
                          onClick={() => {
                            setCardIdx((i) => (i + 1) % flashcards.length);
                            setFlipped(false);
                          }}
                          className="btn-secondary py-2 px-3 text-xs"
                        >
                          Next <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
