import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Send,
  Loader2,
  FileText,
  ExternalLink,
  Plus,
  Trash2,
  MessageSquare,
} from 'lucide-react';
import { AiAssistantIcon } from '../components/BrandLogo';
import toast from 'react-hot-toast';
import api from '../api/axios';
import Layout from '../components/Layout';
import MarkdownText from '../components/MarkdownText';
import { timeAgo, getErrorMessage } from '../utils/format';

const STARTERS = [
  'What are people talking about on FriendApp?',
  'Summarize recent posts about MERN or React',
  'Are there any uploaded PDFs, DOCX, or XLSX files I can learn from?',
];

export default function Assistant() {
  const [status, setStatus] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [showHistoryMobile, setShowHistoryMobile] = useState(false);
  const endRef = useRef(null);

  const loadConversations = useCallback(() => {
    api
      .get('/ai/conversations')
      .then(({ data }) => setConversations(data.conversations || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    api
      .get('/ai/status')
      .then(({ data }) => setStatus(data))
      .catch(() => {});
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, asking]);

  const startNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setShowHistoryMobile(false);
  };

  const openConversation = async (id) => {
    try {
      const { data } = await api.get(`/ai/conversations/${id}`);
      setActiveConvId(data.conversation._id);
      setMessages(data.conversation.messages || []);
      setShowHistoryMobile(false);
    } catch {
      toast.error('Could not load saved chat.');
    }
  };

  const deleteConversation = async (e, id) => {
    e.stopPropagation();
    try {
      await api.delete(`/ai/conversations/${id}`);
      setConversations((prev) => prev.filter((c) => c._id !== id));
      if (activeConvId === id) {
        setActiveConvId(null);
        setMessages([]);
      }
      toast.success('Chat deleted');
    } catch {
      toast.error('Could not delete chat');
    }
  };

  const sendQuestion = async (promptText) => {
    const q = String(promptText || question).trim();
    if (!q || asking) return;
    setMessages((prev) => [...prev, { role: 'user', content: q }]);
    setQuestion('');
    setAsking(true);

    try {
      const { data } = await api.post('/ai/ask', {
        question: q,
        conversationId: activeConvId,
      });
      if (data.conversationId) {
        setActiveConvId(data.conversationId);
        loadConversations();
      }
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.answer,
          citations: data.citations || [],
        },
      ]);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not reach AI assistant.'));
    } finally {
      setAsking(false);
    }
  };

  return (
    <Layout wide>
      <div className="card flex h-[calc(100dvh-9rem)] md:h-[calc(100dvh-3rem)] w-full min-w-0 overflow-hidden">
        {/* Persistent Chat History Sidebar */}
        <aside
          className={`w-full md:w-64 border-r border-slate-200 dark:border-slate-800 flex flex-col shrink-0 bg-slate-50/70 dark:bg-slate-900/60 ${
            showHistoryMobile ? 'flex' : 'hidden md:flex'
          }`}
        >
          <div className="p-3 border-b border-slate-200 dark:border-slate-800">
            <button onClick={startNewChat} className="btn-primary w-full py-2 text-xs">
              <Plus className="w-4 h-4" /> New AI chat
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {conversations.length === 0 ? (
              <p className="text-[11px] text-slate-400 text-center py-6 px-3">
                Your saved AI chats will appear here automatically.
              </p>
            ) : (
              conversations.map((c) => (
                <div
                  key={c._id}
                  onClick={() => openConversation(c._id)}
                  className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer transition ${
                    activeConvId === c._id
                      ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                      : 'hover:bg-slate-200/60 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{c.title}</p>
                      <p className="text-[10px] text-slate-400">{timeAgo(c.updatedAt)}</p>
                    </div>
                  </div>
                  <button
                    onClick={(e) => deleteConversation(e, c._id)}
                    className="p-1 rounded-lg text-slate-400 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition shrink-0"
                    aria-label="Delete chat"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Main Chat Pane */}
        <div
          className={`flex-1 flex flex-col min-w-0 ${
            showHistoryMobile ? 'hidden md:flex' : 'flex'
          }`}
        >
          {/* Header */}
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-brand-600/10 via-purple-500/10 to-pink-500/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                <AiAssistantIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-bold truncate">FriendApp AI Assistant</h1>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {status?.label || 'Hybrid RAG'} · Persistent chat history saved in MongoDB
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowHistoryMobile((v) => !v)}
              className="md:hidden btn-secondary py-1.5 px-2.5 text-xs"
            >
              History
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-8">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-600 to-cyan-500 text-white flex items-center justify-center shadow-md">
                  <AiAssistantIcon className="w-7 h-7" />
                </div>
                <div className="max-w-md">
                  <h2 className="text-base font-bold">Ask anything across FriendApp</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Every uploaded PDF, DOCX, XLSX, TXT, MD, CSV, JSON, and post is automatically
                    indexed for RAG. Your conversations here are saved automatically.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 max-w-lg">
                  {STARTERS.map((s) => (
                    <button
                      key={s}
                      onClick={() => sendQuestion(s)}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-brand-50 dark:bg-slate-800 dark:hover:bg-brand-950/60 text-slate-700 dark:text-slate-200 transition"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed break-words ${
                      msg.role === 'user'
                        ? 'bg-brand-600 text-white rounded-br-md whitespace-pre-wrap'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-md'
                    }`}
                  >
                    {msg.role === 'assistant' ? (
                      <MarkdownText content={msg.content} />
                    ) : (
                      msg.content
                    )}
                  </div>

                  {msg.citations?.length > 0 && (
                    <div className="mt-2 space-y-1.5 max-w-[85%]">
                      {msg.citations.map((cite, cIdx) => (
                        <Link
                          key={cIdx}
                          to={cite.postId ? `/post/${cite.postId}` : '#'}
                          className="flex items-start gap-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2.5 text-[11px] hover:border-brand-400 transition"
                        >
                          <FileText className="w-3.5 h-3.5 text-brand-500 shrink-0 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-brand-600 dark:text-brand-400 flex items-center gap-1">
                              {cite.sourceName} · Chunk #{cite.chunkIndex}
                              <ExternalLink className="w-3 h-3" />
                            </p>
                            <p className="text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                              {cite.excerpt}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
            {asking && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-brand-500" />
                Retrieving matching posts &amp; documents...
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion();
            }}
            className="p-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question about posts or files..."
              className="flex-1 min-w-0 rounded-full bg-slate-100 dark:bg-slate-800 px-3.5 sm:px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30"
            />
            <button
              type="submit"
              disabled={asking || !question.trim()}
              className="p-2.5 rounded-full bg-gradient-to-r from-violet-600 to-cyan-500 text-white disabled:opacity-50 transition"
              aria-label="Send question"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </Layout>
  );
}
