import { useEffect, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Send,
  MessageCircle,
  Search,
  ArrowLeft,
  ImagePlus,
  X,
  Check,
  CheckCheck,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import Layout from '../components/Layout';
import Avatar from '../components/Avatar';
import EmojiPicker from '../components/EmojiPicker';
import { timeAgo } from '../utils/format';

const QUICK_REACTIONS = ['❤️', '👍', '😂', '😮', '🔥'];

export default function Messages() {
  const { user } = useAuth();
  const { socket, isUserOnline, setUnreadMessages } = useSocket();
  const [searchParams] = useSearchParams();
  const preselectedUserId = searchParams.get('user');

  const [conversations, setConversations] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeUser, setActiveUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [mediaFile, setMediaFile] = useState(null);
  const [mediaPreview, setMediaPreview] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  const bottomRef = useRef(null);
  const typingTimerRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    setUnreadMessages(0);
    api
      .get('/messages/conversations')
      .then(({ data }) => setConversations(data.conversations || []))
      .catch(() => {});
    api
      .get('/users/suggestions?limit=20')
      .then(({ data }) => setAllUsers(data.users || []))
      .catch(() => {});
  }, [setUnreadMessages]);

  useEffect(() => {
    if (!preselectedUserId) return;
    api
      .get(`/messages/${preselectedUserId}`)
      .then(({ data }) => {
        setActiveUser(data.user);
        setMessages(data.messages || []);
      })
      .catch(() => {});
  }, [preselectedUserId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (msg) => {
      const senderId = msg.sender?._id || msg.sender;
      const recipientId = msg.recipient?._id || msg.recipient;
      const otherUser = senderId === user?._id ? msg.recipient : msg.sender;
      const otherId = otherUser?._id || (senderId === user?._id ? recipientId : senderId);

      setConversations((prev) => {
        const rest = prev.filter((c) => c.user._id !== otherId);
        return [
          {
            user: typeof otherUser === 'object' ? otherUser : { _id: otherId },
            lastMessage: msg,
            unreadCount: activeUser?._id === otherId || senderId === user?._id ? 0 : 1,
          },
          ...rest,
        ];
      });

      if (activeUser && (senderId === activeUser._id || recipientId === activeUser._id)) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === msg._id)) return prev;
          return [...prev, msg];
        });
        setIsTyping(false);

        if (senderId === activeUser._id) {
          api.post(`/messages/${activeUser._id}/read`).catch(() => {});
        }
      }
    };

    const handleRead = ({ by, readAt }) => {
      if (activeUser?._id === by) {
        setMessages((prev) =>
          prev.map((m) =>
            (m.sender?._id || m.sender) === user?._id ? { ...m, read: true, readAt } : m
          )
        );
      }
    };

    const handleReacted = ({ messageId, reactions }) => {
      setMessages((prev) =>
        prev.map((m) => (m._id === messageId ? { ...m, reactions } : m))
      );
    };

    const handleDeleted = ({ messageId }) => {
      setMessages((prev) => prev.filter((m) => m._id !== messageId));
    };

    const handleTypingStart = ({ from }) => {
      if (activeUser?._id === from) setIsTyping(true);
    };

    const handleTypingStop = ({ from }) => {
      if (activeUser?._id === from) setIsTyping(false);
    };

    socket.on('message:new', handleNewMessage);
    socket.on('message:read', handleRead);
    socket.on('message:reacted', handleReacted);
    socket.on('message:deleted', handleDeleted);
    socket.on('typing:start', handleTypingStart);
    socket.on('typing:stop', handleTypingStop);

    return () => {
      socket.off('message:new', handleNewMessage);
      socket.off('message:read', handleRead);
      socket.off('message:reacted', handleReacted);
      socket.off('message:deleted', handleDeleted);
      socket.off('typing:start', handleTypingStart);
      socket.off('typing:stop', handleTypingStop);
    };
  }, [socket, activeUser, user?._id]);

  const openConversation = async (targetUser) => {
    setActiveUser(targetUser);
    setIsTyping(false);
    try {
      const { data } = await api.get(`/messages/${targetUser._id}`);
      setMessages(data.messages || []);
      setConversations((prev) =>
        prev.map((c) => (c.user._id === targetUser._id ? { ...c, unreadCount: 0 } : c))
      );
    } catch {
      toast.error('Could not load conversation');
    }
  };

  const handleTypingInput = (val) => {
    setText(val);
    if (!socket || !activeUser) return;
    socket.emit('typing:start', { to: activeUser._id });
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      socket.emit('typing:stop', { to: activeUser._id });
    }, 1200);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!activeUser || (!text.trim() && !mediaFile)) return;
    try {
      const formData = new FormData();
      if (text.trim()) formData.append('text', text.trim());
      if (mediaFile) formData.append('media', mediaFile);

      const { data } = await api.post(`/messages/${activeUser._id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setMessages((prev) => {
        if (prev.some((m) => m._id === data.message._id)) return prev;
        return [...prev, data.message];
      });
      setText('');
      setMediaFile(null);
      setMediaPreview('');
      socket?.emit('typing:stop', { to: activeUser._id });
    } catch {
      toast.error('Failed to send message');
    }
  };

  const handleReactMessage = async (messageId, emoji) => {
    try {
      const { data } = await api.post(`/messages/item/${messageId}/react`, { emoji });
      setMessages((prev) =>
        prev.map((m) => (m._id === messageId ? { ...m, reactions: data.reactions } : m))
      );
    } catch {
      toast.error('Could not react to message');
    }
  };

  const handleDeleteMessage = async (messageId) => {
    try {
      await api.delete(`/messages/item/${messageId}`);
      setMessages((prev) => prev.filter((m) => m._id !== messageId));
      toast.success('Message deleted');
    } catch {
      toast.error('Could not delete message');
    }
  };

  const filteredSearchUsers = searchQuery.trim()
    ? allUsers.filter(
        (u) =>
          u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          u.username.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  return (
    <Layout wide>
      <div className="card overflow-hidden flex h-[calc(100dvh-9rem)] md:h-[calc(100dvh-3rem)] w-full min-w-0">
        {/* Conversation List */}
        <div
          className={`w-full md:w-80 border-r border-slate-200 dark:border-slate-800 flex flex-col ${
            activeUser ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <h1 className="text-lg font-bold">Messages</h1>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Start a new chat..."
                className="input-field pl-9 py-2 rounded-full text-xs"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
            {filteredSearchUsers.length > 0 && (
              <div className="p-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 px-2 mb-1">
                  New chat
                </p>
                {filteredSearchUsers.map((u) => (
                  <button
                    key={u._id}
                    onClick={() => {
                      openConversation(u);
                      setSearchQuery('');
                    }}
                    className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition"
                  >
                    <Avatar user={u} size="sm" showOnline />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{u.name}</p>
                      <p className="text-xs text-slate-400 truncate">@{u.username}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {conversations.length === 0 ? (
              <div className="p-6 text-center space-y-3">
                <p className="text-xs text-slate-500">No conversations yet. Pick a friend!</p>
                <div className="space-y-1.5">
                  {allUsers.slice(0, 4).map((u) => (
                    <button
                      key={u._id}
                      onClick={() => openConversation(u)}
                      className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition text-left"
                    >
                      <Avatar user={u} size="sm" showOnline />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{u.name}</p>
                        <p className="text-[11px] text-slate-400 truncate">@{u.username}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              conversations.map(({ user: convUser, lastMessage, unreadCount }) => (
                <button
                  key={convUser._id}
                  onClick={() => openConversation(convUser)}
                  className={`w-full flex items-center gap-3 p-3.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                    activeUser?._id === convUser._id ? 'bg-brand-50/70 dark:bg-brand-950/30' : ''
                  }`}
                >
                  <Avatar user={convUser} size="md" showOnline />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold truncate">{convUser.name}</p>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {timeAgo(lastMessage?.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {lastMessage?.text || (lastMessage?.mediaUrl ? '📷 Photo' : '')}
                    </p>
                  </div>
                  {unreadCount > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-brand-600 text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>

        {/* Active Chat Pane */}
        <div className={`flex-1 flex flex-col ${!activeUser ? 'hidden md:flex' : 'flex'}`}>
          {!activeUser ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
              <div className="w-14 h-14 rounded-2xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center mb-3">
                <MessageCircle className="w-7 h-7" />
              </div>
              <h2 className="font-bold text-base">Your Messages</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs mt-1">
                Real-time chat with read receipts, reactions, and media sharing.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                <button
                  onClick={() => setActiveUser(null)}
                  className="md:hidden p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <Link to={`/profile/${activeUser.username}`} className="flex items-center gap-3 min-w-0">
                  <Avatar user={activeUser} size="sm" showOnline />
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{activeUser.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {isTyping
                        ? 'Typing...'
                        : isUserOnline(activeUser._id)
                          ? 'Active now'
                          : `@${activeUser.username}`}
                    </p>
                  </div>
                </Link>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50 dark:bg-slate-950/40">
                {messages.map((msg) => {
                  const senderId = msg.sender?._id || msg.sender;
                  const mine = senderId === user?._id;
                  const reactions = msg.reactions || [];

                  return (
                    <div key={msg._id} className={`flex flex-col min-w-0 ${mine ? 'items-end' : 'items-start'} group`}>
                      <div
                        className={`relative max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm break-words [overflow-wrap:anywhere] ${
                          mine
                            ? 'bg-brand-600 text-white rounded-br-md'
                            : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200/70 dark:border-slate-700 rounded-bl-md'
                        }`}
                      >
                        {msg.mediaUrl && (
                          <img
                            src={msg.mediaUrl}
                            alt="Chat attachment"
                            className="rounded-xl mb-1.5 max-h-60 w-full object-cover"
                          />
                        )}
                        {msg.text && <p className="break-words">{msg.text}</p>}
                        <div
                          className={`flex items-center gap-1 text-[10px] mt-1 ${
                            mine ? 'text-indigo-100 justify-end' : 'text-slate-400'
                          }`}
                        >
                          <span>{timeAgo(msg.createdAt)}</span>
                          {mine &&
                            (msg.read ? (
                              <CheckCheck className="w-3.5 h-3.5 text-sky-300" title="Seen" />
                            ) : (
                              <Check className="w-3.5 h-3.5 text-indigo-200" title="Sent" />
                            ))}
                        </div>
                      </div>

                      {/* Reactions + compact hover/tap actions below bubble (never clips horizontally) */}
                      <div className={`flex items-center gap-1.5 mt-0.5 px-1 ${mine ? 'flex-row-reverse' : 'flex-row'}`}>
                        {reactions.length > 0 && (
                          <div className="flex gap-1">
                            {reactions.map((r, idx) => (
                              <span
                                key={idx}
                                className="text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full px-1.5 py-0.5 shadow-sm"
                              >
                                {r.emoji}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition flex items-center gap-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full px-1.5 py-0.5 shadow-sm">
                          {QUICK_REACTIONS.slice(0, 3).map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => handleReactMessage(msg._id, em)}
                              className="text-xs hover:scale-125 transition px-0.5"
                            >
                              {em}
                            </button>
                          ))}
                          {mine && (
                            <button
                              type="button"
                              onClick={() => handleDeleteMessage(msg._id)}
                              className="p-0.5 text-slate-400 hover:text-rose-500"
                              aria-label="Delete message"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {isTyping && (
                  <div className="flex justify-start">
                    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-2 text-xs text-slate-400 italic">
                      {activeUser.name} is typing...
                    </div>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              <form
                onSubmit={handleSend}
                className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2"
              >
                {mediaPreview && (
                  <div className="relative inline-block">
                    <img
                      src={mediaPreview}
                      alt="Preview"
                      className="h-20 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setMediaFile(null);
                        setMediaPreview('');
                      }}
                      className="absolute -top-2 -right-2 p-1 rounded-full bg-black/70 text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setMediaFile(f);
                      setMediaPreview(URL.createObjectURL(f));
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                    aria-label="Attach image"
                  >
                    <ImagePlus className="w-5 h-5" />
                  </button>
                  <EmojiPicker onSelect={(emoji) => setText((prev) => prev + emoji)} />
                  <input
                    type="text"
                    value={text}
                    onChange={(e) => handleTypingInput(e.target.value)}
                    placeholder="Type a message..."
                    className="flex-1 min-w-0 rounded-full bg-slate-100 dark:bg-slate-800 px-3.5 sm:px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                  />
                  <button
                    type="submit"
                    disabled={!text.trim() && !mediaFile}
                    className="p-2.5 rounded-full bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-50 transition"
                    aria-label="Send message"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </Layout>
  );
}
