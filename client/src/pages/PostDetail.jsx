import { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, MessageSquareOff } from 'lucide-react';
import api from '../api/axios';
import Layout from '../components/Layout';
import PostCard from '../components/PostCard';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';

export default function PostDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/posts/${id}`)
      .then(({ data }) => setPost(data.post))
      .catch(() => setPost(null))
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <Layout>
      <div className="space-y-4">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-brand-600"
        >
          <ArrowLeft className="w-4 h-4" /> Back to feed
        </Link>

        {loading ? (
          <LoadingSpinner label="Loading post..." />
        ) : !post ? (
          <EmptyState
            icon={MessageSquareOff}
            title="Post not found"
            description="This post may have been deleted or the link is invalid."
            action={
              <button onClick={() => navigate('/')} className="btn-primary">
                Go Home
              </button>
            }
          />
        ) : (
          <PostCard
            post={post}
            defaultShowComments
            onPostUpdated={setPost}
            onPostDeleted={() => navigate('/', { replace: true })}
          />
        )}
      </div>
    </Layout>
  );
}
