import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Hash, Compass, BadgeCheck, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import Layout from '../components/Layout';
import PostCard from '../components/PostCard';
import Avatar from '../components/Avatar';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';

export default function Explore() {
  const { user: currentUser, refreshUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  const initialTag = searchParams.get('tag') || '';

  const [query, setQuery] = useState(initialQ);
  const [activeTag, setActiveTag] = useState(initialTag);
  const [posts, setPosts] = useState([]);
  const [users, setUsers] = useState([]);
  const [hashtags, setHashtags] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setQuery(searchParams.get('q') || '');
    setActiveTag(searchParams.get('tag') || '');
  }, [searchParams]);

  useEffect(() => {
    api
      .get('/posts/trending/hashtags')
      .then(({ data }) => setHashtags(data.tags || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const q = searchParams.get('q') || '';
    const tag = searchParams.get('tag') || '';

    const params = new URLSearchParams({ feed: 'all', limit: '20' });
    if (q) params.set('q', q);
    if (tag) params.set('tag', tag);

    const requests = [api.get(`/posts?${params.toString()}`)];
    if (q) {
      requests.push(api.get(`/users/search?q=${encodeURIComponent(q)}`));
    } else {
      requests.push(api.get('/users/suggestions?limit=6'));
    }

    Promise.all(requests)
      .then(([postRes, userRes]) => {
        if (!active) return;
        setPosts(postRes.data.posts || []);
        setUsers(userRes.data.users || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [searchParams]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed) {
      setSearchParams({ q: trimmed });
    } else {
      setSearchParams({});
    }
  };

  const handleFollow = async (targetId) => {
    try {
      const { data } = await api.post(`/users/${targetId}/follow`);
      setUsers((prev) =>
        prev.map((u) => (u._id === targetId ? { ...u, isFollowing: data.following } : u))
      );
      refreshUser();
    } catch {
      toast.error('Could not update follow status');
    }
  };

  return (
    <Layout>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Explore</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Discover new friends, trending hashtags, and popular posts.
          </p>
        </div>

        {/* Search Input */}
        <form onSubmit={handleSubmit} className="relative flex flex-wrap sm:flex-nowrap gap-2">
          <div className="relative flex-1 min-w-0 basis-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people or posts..."
              className="input-field pl-10 pr-9"
            />
            {(query || activeTag) && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setActiveTag('');
                  setSearchParams({});
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button type="submit" className="btn-primary">
            Search
          </button>
        </form>

        {/* Trending Hashtag Pills */}
        {hashtags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {hashtags.map(({ tag, count }) => {
              const selected = activeTag.toLowerCase() === tag.toLowerCase();
              return (
                <button
                  key={tag}
                  onClick={() =>
                    setSearchParams(selected ? {} : { tag })
                  }
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                    selected
                      ? 'bg-brand-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-brand-400'
                  }`}
                >
                  <Hash className="w-3 h-3" />
                  {tag}
                  <span className={`text-[10px] ${selected ? 'text-indigo-200' : 'text-slate-400'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {loading ? (
          <LoadingSpinner label="Searching..." />
        ) : (
          <>
            {/* Matching Users */}
            {users.length > 0 && (
              <section className="card p-4 space-y-3">
                <h2 className="text-sm font-bold">
                  {searchParams.get('q') ? 'People' : 'People you may know'}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {users.map((u) => (
                    <div
                      key={u._id}
                      className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60"
                    >
                      <Link
                        to={`/profile/${u.username}`}
                        className="flex items-center gap-2.5 min-w-0 flex-1"
                      >
                        <Avatar user={u} size="sm" showOnline />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <p className="text-sm font-semibold truncate">{u.name}</p>
                            {u.verified && (
                              <BadgeCheck className="w-3.5 h-3.5 text-brand-500 shrink-0" />
                            )}
                          </div>
                          <p className="text-xs text-slate-500 truncate">@{u.username}</p>
                        </div>
                      </Link>
                      {u._id !== currentUser?._id && (
                        <button
                          onClick={() => handleFollow(u._id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition ${
                            u.isFollowing
                              ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                              : 'bg-brand-600 hover:bg-brand-700 text-white'
                          }`}
                        >
                          {u.isFollowing ? 'Following' : 'Follow'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Matching Posts */}
            {posts.length === 0 ? (
              <EmptyState
                icon={Compass}
                title="No matching posts"
                description="Try searching another keyword or clearing the active hashtag filter."
              />
            ) : (
              <div className="space-y-4">
                {posts.map((post) => (
                  <PostCard
                    key={post._id}
                    post={post}
                    onPostUpdated={(updated) =>
                      setPosts((prev) =>
                        prev.map((p) => (p._id === updated._id ? updated : p))
                      )
                    }
                    onPostDeleted={(postId) =>
                      setPosts((prev) => prev.filter((p) => p._id !== postId))
                    }
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}
