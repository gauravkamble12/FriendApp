import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, Newspaper, Loader2 } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import Layout from '../components/Layout';
import EmailVerifyBanner from '../components/EmailVerifyBanner';
import CatchMeUpModal from '../components/CatchMeUpModal';
import { AiAssistantIcon } from '../components/BrandLogo';
import StoriesBar from '../components/StoriesBar';
import CreatePost from '../components/CreatePost';
import PostCard from '../components/PostCard';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';

export default function Home() {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [feed, setFeed] = useState('all'); // 'all' | 'following' | 'media' | 'polls'
  const [posts, setPosts] = useState([]);
  const [pendingPosts, setPendingPosts] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [catchMeUpOpen, setCatchMeUpOpen] = useState(false);
  const sentinelRef = useRef(null);

  const loadPosts = useCallback(async (feedType, pageNum = 1, append = false) => {
    if (append) setLoadingMore(true);
    else setLoading(true);

    try {
      const { data } = await api.get(`/posts?feed=${feedType}&page=${pageNum}&limit=10`);
      setPosts((prev) => (append ? [...prev, ...(data.posts || [])] : data.posts || []));
      setHasMore(Boolean(data.hasMore));
      setPage(pageNum);
    } catch {
      // handled with empty state
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    setPendingPosts([]);
    loadPosts(feed, 1, false);
  }, [feed, loadPosts]);

  // Infinite scroll via IntersectionObserver
  useEffect(() => {
    if (!hasMore || loadingMore || loading) return;
    const node = sentinelRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadPosts(feed, page + 1, true);
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, loading, feed, page, loadPosts]);

  // Real-time Socket.IO feed updates
  useEffect(() => {
    if (!socket) return;

    const handlePostCreated = (newPost) => {
      if (newPost.author?._id === user?._id) return;
      setPendingPosts((prev) => {
        if (prev.some((p) => p._id === newPost._id)) return prev;
        return [newPost, ...prev];
      });
    };

    const handlePostUpdated = ({ _id, content, hashtags }) => {
      setPosts((prev) =>
        prev.map((p) => (p._id === _id ? { ...p, content, hashtags } : p))
      );
    };

    const handlePostDeleted = ({ postId }) => {
      setPosts((prev) => prev.filter((p) => p._id !== postId));
      setPendingPosts((prev) => prev.filter((p) => p._id !== postId));
    };

    const handlePostLiked = ({
      postId,
      likesCount,
      reactionCounts,
      topReactions,
      userId,
      liked,
      myReaction,
    }) => {
      setPosts((prev) =>
        prev.map((p) => {
          if (p._id !== postId) return p;
          return {
            ...p,
            likesCount,
            reactionCounts: reactionCounts ?? p.reactionCounts,
            topReactions: topReactions ?? p.topReactions,
            isLiked: userId === user?._id ? liked : p.isLiked,
            myReaction: userId === user?._id ? myReaction : p.myReaction,
          };
        })
      );
    };

    const handlePollVoted = ({ postId, poll }) => {
      setPosts((prev) =>
        prev.map((p) => {
          if (p._id !== postId) return p;
          return {
            ...p,
            poll: {
              ...poll,
              userVotedOptionId: p.poll?.userVotedOptionId || null,
            },
          };
        })
      );
    };

    const handlePostReposted = ({ postId, repostsCount }) => {
      setPosts((prev) =>
        prev.map((p) => (p._id === postId ? { ...p, repostsCount } : p))
      );
    };

    const handleCommentCreated = ({ postId, commentsCount }) => {
      setPosts((prev) =>
        prev.map((p) => (p._id === postId ? { ...p, commentsCount } : p))
      );
    };

    const handleCommentDeleted = ({ postId, commentsCount }) => {
      setPosts((prev) =>
        prev.map((p) => (p._id === postId ? { ...p, commentsCount } : p))
      );
    };

    const handleAiReady = ({ postId, aiAnalysis }) => {
      setPosts((prev) =>
        prev.map((p) => (p._id === postId ? { ...p, aiAnalysis } : p))
      );
    };

    socket.on('post:created', handlePostCreated);
    socket.on('post:updated', handlePostUpdated);
    socket.on('post:deleted', handlePostDeleted);
    socket.on('post:liked', handlePostLiked);
    socket.on('post:poll_voted', handlePollVoted);
    socket.on('post:reposted', handlePostReposted);
    socket.on('post:ai_ready', handleAiReady);
    socket.on('comment:created', handleCommentCreated);
    socket.on('comment:deleted', handleCommentDeleted);

    return () => {
      socket.off('post:created', handlePostCreated);
      socket.off('post:updated', handlePostUpdated);
      socket.off('post:deleted', handlePostDeleted);
      socket.off('post:liked', handlePostLiked);
      socket.off('post:poll_voted', handlePollVoted);
      socket.off('post:reposted', handlePostReposted);
      socket.off('post:ai_ready', handleAiReady);
      socket.off('comment:created', handleCommentCreated);
      socket.off('comment:deleted', handleCommentDeleted);
    };
  }, [socket, user?._id]);

  const flushPendingPosts = () => {
    setPosts((prev) => {
      const existingIds = new Set(prev.map((p) => p._id));
      const uniqueNew = pendingPosts.filter((p) => !existingIds.has(p._id));
      return [...uniqueNew, ...prev];
    });
    setPendingPosts([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <Layout>
      <div className="space-y-4">
        <EmailVerifyBanner />

        {/* Header & Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight">Home</h1>
            <button
              onClick={() => setCatchMeUpOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-violet-600 to-cyan-500 text-white text-[11px] font-bold shadow-sm hover:opacity-95 transition"
              title="Get a 30-second AI summary of what you missed"
            >
              <AiAssistantIcon className="w-3.5 h-3.5" />
              Catch Me Up
            </button>
          </div>
          <div className="max-w-full overflow-x-auto no-scrollbar">
            <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 min-w-max">
              {[
                { key: 'all', label: 'For You' },
                { key: 'following', label: 'Following' },
                { key: 'media', label: 'Media' },
                { key: 'polls', label: 'Polls' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setFeed(tab.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                    feed === tab.key
                      ? 'bg-white dark:bg-slate-800 text-brand-600 dark:text-brand-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 24h Stories Bar */}
        <StoriesBar />

        {/* Create Post Composer */}
        <CreatePost
          onPostCreated={(newPost) => {
            setPosts((prev) => [newPost, ...prev]);
          }}
        />

        {/* Real-time New Posts Banner */}
        {pendingPosts.length > 0 && (
          <div className="flex justify-center sticky top-4 z-20">
            <button
              onClick={flushPendingPosts}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-lg shadow-brand-500/30 transition animate-bounce"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              Show {pendingPosts.length} new {pendingPosts.length === 1 ? 'post' : 'posts'}
            </button>
          </div>
        )}

        {/* Feed */}
        {loading ? (
          <LoadingSpinner label="Loading feed..." />
        ) : posts.length === 0 ? (
          <EmptyState
            icon={Newspaper}
            title={
              feed === 'following'
                ? 'Your following feed is quiet'
                : feed === 'polls'
                  ? 'No polls yet'
                  : feed === 'media'
                    ? 'No media posts yet'
                    : 'No posts yet'
            }
            description="Create a post, start a poll, or follow more friends from Explore."
          />
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <PostCard
                key={post._id}
                post={post}
                onPostUpdated={(updated) =>
                  setPosts((prev) => prev.map((p) => (p._id === updated._id ? updated : p)))
                }
                onPostDeleted={(postId) =>
                  setPosts((prev) => prev.filter((p) => p._id !== postId))
                }
              />
            ))}

            {hasMore && (
              <div ref={sentinelRef} className="flex justify-center pt-2">
                <button
                  onClick={() => loadPosts(feed, page + 1, true)}
                  disabled={loadingMore}
                  className="btn-secondary"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Loading more...
                    </>
                  ) : (
                    'Load more posts'
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      {catchMeUpOpen && <CatchMeUpModal onClose={() => setCatchMeUpOpen(false)} />}
    </Layout>
  );
}
