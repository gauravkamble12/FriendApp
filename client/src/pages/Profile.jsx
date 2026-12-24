import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  MapPin,
  Link as LinkIcon,
  Calendar,
  BadgeCheck,
  MessageCircle,
  Settings,
  Grid3x3,
  Image as ImageIcon,
  Bookmark,
  Repeat2,
  Heart,
  Lock,
  Ban,
  Flag,
  Activity,
} from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import Layout from '../components/Layout';
import Avatar from '../components/Avatar';
import PostCard from '../components/PostCard';
import EditProfileModal from '../components/EditProfileModal';
import FollowListModal from '../components/FollowListModal';
import ReportModal from '../components/ReportModal';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';

export default function Profile() {
  const { username } = useParams();
  const navigate = useNavigate();
  const { user: currentUser, setUser: setCurrentUser, refreshUser } = useAuth();

  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [tab, setTab] = useState('posts'); // 'posts' | 'media' | 'saved'
  const [loading, setLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [followModalType, setFollowModalType] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);

  const isOwnProfile = currentUser?.username?.toLowerCase() === username?.toLowerCase();

  useEffect(() => {
    setTab('posts');
    setLoading(true);
    api
      .get(`/users/${username}`)
      .then(({ data }) => setProfile(data.user))
      .catch(() => setProfile(null))
      .finally(() => setLoading(false));
  }, [username]);

  const loadTabPosts = useCallback(async () => {
    if (!username) return;
    setPostsLoading(true);
    try {
      const { data } = await api.get(`/posts/user/${username}?tab=${tab}`);
      setPosts(data.posts || []);
    } catch {
      setPosts([]);
    } finally {
      setPostsLoading(false);
    }
  }, [username, tab]);

  useEffect(() => {
    if (profile) loadTabPosts();
  }, [profile, tab, loadTabPosts]);

  const handleToggleFollow = async () => {
    if (!profile) return;
    try {
      const { data } = await api.post(`/users/${profile._id}/follow`);
      setProfile((prev) => ({
        ...prev,
        isFollowing: data.following,
        hasRequestedFollow: data.requested,
        followersCount: data.followersCount,
      }));
      refreshUser();
      toast.success(
        data.requested
          ? `Follow request sent to @${profile.username}`
          : data.following
            ? `Following @${profile.username}`
            : 'Updated'
      );
    } catch {
      toast.error('Could not update follow status');
    }
  };

  const handleToggleBlock = async () => {
    if (!profile) return;
    try {
      const { data } = await api.post(`/users/${profile._id}/block`);
      setProfile((prev) => ({
        ...prev,
        isBlocked: data.blocked,
        isFollowing: false,
        hasRequestedFollow: false,
      }));
      toast.success(data.message);
    } catch {
      toast.error('Could not update block status');
    }
  };

  if (loading) {
    return (
      <Layout>
        <LoadingSpinner label="Loading profile..." />
      </Layout>
    );
  }

  if (!profile) {
    return (
      <Layout>
        <EmptyState
          icon={Grid3x3}
          title="User not found"
          description={`We couldn't find an account with username @${username}.`}
          action={
            <button onClick={() => navigate('/')} className="btn-primary">
              Back to Home
            </button>
          }
        />
      </Layout>
    );
  }

  const tabs = [
    { key: 'posts', label: 'Posts', icon: Grid3x3 },
    { key: 'media', label: 'Media', icon: ImageIcon },
    { key: 'reposts', label: 'Reposts', icon: Repeat2 },
    { key: 'likes', label: 'Likes', icon: Heart },
    ...(isOwnProfile ? [{ key: 'saved', label: 'Saved', icon: Bookmark }] : []),
  ];

  return (
    <Layout>
      <div className="space-y-5">
        {/* Profile Card */}
        <div className="card overflow-hidden">
          <div className="h-36 sm:h-48 bg-gradient-to-r from-brand-500 via-indigo-500 to-pink-500 relative">
            {profile.coverImage && (
              <img
                src={profile.coverImage}
                alt="Cover banner"
                className="w-full h-full object-cover"
              />
            )}
          </div>

          <div className="px-5 pb-5">
            <div className="flex flex-wrap items-end justify-between gap-3 -mt-12 mb-4 relative">
              <div className="rounded-full ring-4 ring-white dark:ring-slate-900">
                <Avatar user={profile} size="xl" showOnline />
              </div>

              <div className="flex items-center gap-2 pt-14 sm:pt-0">
                {isOwnProfile ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => navigate('/settings?tab=tracker')}
                      className="btn-secondary py-2"
                      title="See who followed or unfollowed you with timestamps"
                    >
                      <Activity className="w-4 h-4 text-brand-500" />
                      Tracker
                    </button>
                    <button onClick={() => setEditOpen(true)} className="btn-secondary py-2">
                      <Settings className="w-4 h-4" />
                      Edit profile
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      onClick={() => navigate(`/messages?user=${profile._id}`)}
                      className="btn-secondary py-2 px-3"
                      aria-label="Send message"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
                    <button
                      onClick={handleToggleBlock}
                      className={`btn-secondary py-2 px-3 ${profile.isBlocked ? 'text-rose-600' : ''}`}
                      title={profile.isBlocked ? 'Unblock user' : 'Block user'}
                      aria-label={profile.isBlocked ? 'Unblock user' : 'Block user'}
                    >
                      <Ban className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setReportOpen(true)}
                      className="btn-secondary py-2 px-3"
                      title="Report user"
                      aria-label="Report user"
                    >
                      <Flag className="w-4 h-4" />
                    </button>
                    {!profile.isBlocked && (
                      <button
                        onClick={handleToggleFollow}
                        className={
                          profile.isFollowing || profile.hasRequestedFollow
                            ? 'btn-secondary py-2'
                            : 'btn-primary py-2'
                        }
                      >
                        {profile.isFollowing
                          ? 'Following'
                          : profile.hasRequestedFollow
                            ? 'Requested'
                            : 'Follow'}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <h1 className="text-xl font-extrabold">{profile.name}</h1>
                  {profile.verified && <BadgeCheck className="w-5 h-5 text-brand-500" />}
                  {profile.isPrivate && (
                    <Lock className="w-4 h-4 text-slate-400" title="Private account" />
                  )}
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400">@{profile.username}</p>
              </div>

              {profile.bio && (
                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed max-w-xl">
                  {profile.bio}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400 pt-1">
                {profile.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" /> {profile.location}
                  </span>
                )}
                {profile.website && (
                  <a
                    href={profile.website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-brand-600 dark:text-brand-400 hover:underline"
                  >
                    <LinkIcon className="w-3.5 h-3.5" />{' '}
                    {profile.website.replace(/^https?:\/\//, '')}
                  </a>
                )}
                {profile.createdAt && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> Joined{' '}
                    {format(new Date(profile.createdAt), 'MMMM yyyy')}
                  </span>
                )}
              </div>

              {/* Stats */}
              <div className="flex items-center gap-5 pt-3">
                <div className="text-sm">
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {profile.postsCount ?? posts.length}
                  </span>{' '}
                  <span className="text-slate-500 dark:text-slate-400">Posts</span>
                </div>
                <button
                  onClick={() => setFollowModalType('followers')}
                  className="text-sm hover:underline"
                >
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {profile.followersCount ?? 0}
                  </span>{' '}
                  <span className="text-slate-500 dark:text-slate-400">Followers</span>
                </button>
                <button
                  onClick={() => setFollowModalType('following')}
                  className="text-sm hover:underline"
                >
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {profile.followingCount ?? 0}
                  </span>{' '}
                  <span className="text-slate-500 dark:text-slate-400">Following</span>
                </button>
              </div>
            </div>
          </div>

          {/* Profile Tabs */}
          <div className="flex border-t border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
            {tabs.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`flex-1 min-w-[74px] flex items-center justify-center gap-1.5 px-2 py-3 text-xs font-semibold border-b-2 transition whitespace-nowrap ${
                  tab === key
                    ? 'border-brand-600 text-brand-600 dark:text-brand-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Posts List */}
        {profile.canViewContent === false ? (
          <EmptyState
            icon={Lock}
            title="This account is private"
            description={`Follow @${profile.username} to see their posts, photos, and stories.`}
          />
        ) : postsLoading ? (
          <LoadingSpinner label="Loading posts..." />
        ) : posts.length === 0 ? (
          <EmptyState
            icon={tab === 'saved' ? Bookmark : Grid3x3}
            title={
              tab === 'saved'
                ? 'No saved posts'
                : tab === 'media'
                  ? 'No media posts yet'
                  : 'No posts yet'
            }
            description={
              tab === 'saved'
                ? 'Bookmark posts from your feed to find them easily here.'
                : `@${profile.username} hasn't shared anything in this tab yet.`
            }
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
                onPostDeleted={(postId) => {
                  setPosts((prev) => prev.filter((p) => p._id !== postId));
                  setProfile((prev) => ({
                    ...prev,
                    postsCount: Math.max(0, (prev.postsCount || 1) - 1),
                  }));
                }}
              />
            ))}
          </div>
        )}
      </div>

      {editOpen && (
        <EditProfileModal
          user={profile}
          onClose={() => setEditOpen(false)}
          onSaved={(updatedUser) => {
            setProfile((prev) => ({ ...prev, ...updatedUser }));
            setCurrentUser(updatedUser);
          }}
        />
      )}

      {followModalType && (
        <FollowListModal
          username={profile.username}
          type={followModalType}
          onClose={() => setFollowModalType(null)}
        />
      )}

      {reportOpen && (
        <ReportModal
          targetType="user"
          targetId={profile._id}
          onClose={() => setReportOpen(false)}
        />
      )}
    </Layout>
  );
}
