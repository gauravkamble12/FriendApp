import { useEffect, useState } from 'react';
import { Bookmark } from 'lucide-react';
import api from '../api/axios';
import Layout from '../components/Layout';
import PostCard from '../components/PostCard';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';

export default function Bookmarks() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/posts/saved')
      .then(({ data }) => setPosts(data.posts || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <Layout>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Saved Posts</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Your private collection of bookmarked posts.
          </p>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading saved posts..." />
        ) : posts.length === 0 ? (
          <EmptyState
            icon={Bookmark}
            title="No bookmarks yet"
            description="Tap the bookmark icon on any post to save it here for later."
          />
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <PostCard
                key={post._id}
                post={post}
                onPostUpdated={(updated) => {
                  if (!updated.isSaved) {
                    setPosts((prev) => prev.filter((p) => p._id !== updated._id));
                  } else {
                    setPosts((prev) =>
                      prev.map((p) => (p._id === updated._id ? updated : p))
                    );
                  }
                }}
                onPostDeleted={(postId) =>
                  setPosts((prev) => prev.filter((p) => p._id !== postId))
                }
              />
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
