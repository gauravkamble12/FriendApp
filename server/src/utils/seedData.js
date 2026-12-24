const User = require('../models/User');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Notification = require('../models/Notification');
const Message = require('../models/Message');
const Story = require('../models/Story');

async function seedDemoData({ clearExisting = false } = {}) {
  if (clearExisting) {
    await Promise.all([
      User.deleteMany({}),
      Post.deleteMany({}),
      Comment.deleteMany({}),
      Notification.deleteMany({}),
      Message.deleteMany({}),
      Story.deleteMany({}),
    ]);
  }

  const users = await User.create([
    {
      name: 'Aarav Sharma',
      username: 'aarav',
      email: 'aarav@friendapp.dev',
      password: 'password123',
      bio: 'Full-stack MERN developer building real-time web apps. Coffee & code.',
      location: 'Bengaluru, India',
      website: 'https://github.com',
      verified: true,
      emailVerified: true,
      avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Aarav&backgroundColor=c7d2fe',
      coverImage:
        'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=1200&q=80',
    },
    {
      name: 'Maya Patel',
      username: 'maya',
      email: 'maya@friendapp.dev',
      password: 'password123',
      bio: 'Product designer & photographer. Chasing sunsets and clean typography.',
      location: 'Mumbai, India',
      verified: true,
      emailVerified: true,
      avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Maya&backgroundColor=fbcfe8',
      coverImage:
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80',
    },
    {
      name: 'Liam Carter',
      username: 'liam',
      email: 'liam@friendapp.dev',
      password: 'password123',
      bio: 'Frontend enthusiast, Tailwind CSS nerd, and weekend hiker.',
      location: 'Austin, TX',
      emailVerified: true,
      avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Liam&backgroundColor=bae6fd',
      coverImage:
        'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=80',
    },
    {
      name: 'Sophia Chen',
      username: 'sophia',
      email: 'sophia@friendapp.dev',
      password: 'password123',
      bio: 'Documenting travel, street food, and life as a software engineer.',
      location: 'Singapore',
      emailVerified: true,
      avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Sophia&backgroundColor=bbf7d0',
      coverImage:
        'https://images.unsplash.com/photo-1525625293386-3f8f99389edd?auto=format&fit=crop&w=1200&q=80',
    },
  ]);

  const [aarav, maya, liam, sophia] = users;

  aarav.following = [maya._id, liam._id, sophia._id];
  aarav.followers = [maya._id, liam._id];

  maya.following = [aarav._id, sophia._id];
  maya.followers = [aarav._id, liam._id, sophia._id];

  liam.following = [aarav._id, maya._id];
  liam.followers = [aarav._id];

  sophia.following = [maya._id];
  sophia.followers = [aarav._id, maya._id];

  const posts = await Post.create([
    {
      author: aarav._id,
      content:
        'Just shipped FriendApp 2.0! Stories, interactive polls, reactions, threaded replies, reposts, dual-token auth, and Cloudinary media uploads. Shoutout to @maya and @liam for testing! #mern #react #socketio',
      media: [
        {
          url: 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=1200&q=80',
          type: 'image',
        },
      ],
      hashtags: ['mern', 'react', 'socketio'],
      mentions: ['maya', 'liam'],
      likes: [maya._id, liam._id, sophia._id],
      reactions: [
        { user: maya._id, type: 'fire' },
        { user: liam._id, type: 'love' },
        { user: sophia._id, type: 'wow' },
      ],
      reposts: [maya._id],
      commentsCount: 3,
      createdAt: new Date(Date.now() - 1000 * 60 * 35),
    },
    {
      author: liam._id,
      content: 'Quick developer poll — which stack are you building your next side project with? #webdev #poll #mern',
      poll: {
        question: 'Favorite full-stack combo for 2026?',
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 48),
        options: [
          { text: 'MERN (MongoDB + Express + React + Node)', votes: [aarav._id, maya._id] },
          { text: 'Next.js + PostgreSQL', votes: [sophia._id] },
          { text: 'Vue + Supabase', votes: [] },
        ],
      },
      hashtags: ['webdev', 'poll', 'mern'],
      likes: [aarav._id, sophia._id],
      reactions: [
        { user: aarav._id, type: 'like' },
        { user: sophia._id, type: 'haha' },
      ],
      commentsCount: 1,
      createdAt: new Date(Date.now() - 1000 * 60 * 90),
    },
    {
      author: maya._id,
      content:
        'Golden hour by the coast never disappoints. Sometimes stepping away from the screen is the best debugging trick. #photography #sunset #design',
      media: [
        {
          url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80',
          type: 'image',
        },
      ],
      hashtags: ['photography', 'sunset', 'design'],
      likes: [aarav._id, liam._id],
      reactions: [
        { user: aarav._id, type: 'love' },
        { user: liam._id, type: 'wow' },
      ],
      commentsCount: 1,
      createdAt: new Date(Date.now() - 1000 * 60 * 180),
    },
    {
      author: sophia._id,
      content:
        'Weekend brunch + planning the next feature sprint. Drop your favorite productivity tip below! #lifestyle #coding #mern',
      media: [
        {
          url: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1200&q=80',
          type: 'image',
        },
      ],
      hashtags: ['lifestyle', 'coding', 'mern'],
      likes: [maya._id, aarav._id],
      reactions: [
        { user: maya._id, type: 'love' },
        { user: aarav._id, type: 'fire' },
      ],
      commentsCount: 0,
      createdAt: new Date(Date.now() - 1000 * 60 * 480),
    },
  ]);

  aarav.pinnedPost = posts[0]._id;
  aarav.savedPosts = [posts[2]._id];
  await Promise.all(users.map((u) => u.save()));

  const c1 = await Comment.create({
    post: posts[0]._id,
    author: maya._id,
    content: 'Reactions, stories AND polls? This feels like a real production app!',
    likes: [aarav._id],
  });

  await Comment.create([
    {
      post: posts[0]._id,
      author: aarav._id,
      parentComment: c1._id,
      content: 'Appreciate it @maya! Try replying right here — threaded replies work live too.',
      likes: [maya._id],
    },
    {
      post: posts[0]._id,
      author: liam._id,
      content: 'Love the dark mode palette too. Great showcase project!',
      likes: [aarav._id, maya._id],
    },
    {
      post: posts[1]._id,
      author: aarav._id,
      content: 'MERN + Tailwind + Socket.IO all the way!',
      likes: [liam._id],
    },
    {
      post: posts[2]._id,
      author: aarav._id,
      content: 'Incredible shot, Maya! Those colors are unreal.',
      likes: [maya._id],
    },
  ]);

  await Story.create([
    {
      author: maya._id,
      type: 'image',
      mediaUrl:
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=900&q=80',
      text: 'Evening walk by the ocean 🌅',
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 20),
    },
    {
      author: liam._id,
      type: 'text',
      text: 'Shipping dark mode polish + live polls today 🚀',
      bgGradient: 'from-blue-600 via-indigo-600 to-violet-600',
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 18),
    },
    {
      author: sophia._id,
      type: 'image',
      mediaUrl:
        'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=900&q=80',
      text: 'Morning latte before standup ☕',
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 22),
    },
  ]);

  await Notification.create([
    {
      recipient: aarav._id,
      sender: maya._id,
      type: 'reaction',
      post: posts[0]._id,
      text: 'fire',
    },
    {
      recipient: aarav._id,
      sender: maya._id,
      type: 'comment',
      post: posts[0]._id,
      text: 'Reactions, stories AND polls? This feels like a real production app!',
    },
    {
      recipient: aarav._id,
      sender: maya._id,
      type: 'repost',
      post: posts[0]._id,
      text: 'reposted your post',
    },
    {
      recipient: aarav._id,
      sender: liam._id,
      type: 'follow',
      text: 'started following you',
    },
  ]);

  await Message.create([
    {
      sender: maya._id,
      recipient: aarav._id,
      text: 'Hey Aarav! Just tested the new real-time chat — works like a charm.',
      read: false,
      createdAt: new Date(Date.now() - 1000 * 60 * 15),
    },
  ]);

  return { usersCount: users.length, postsCount: posts.length };
}

module.exports = { seedDemoData };
