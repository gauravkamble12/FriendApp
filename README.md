# FriendApp — MERN Stack Social Networking App

A complete, real-time **MERN stack** social networking platform built with **MongoDB**, **Express.js**, **React (Vite)**, **Node.js**, **Tailwind CSS**, **HTML5**, and **Socket.IO**.

## Features

- **Authentication & Security**: Sign up, sign in (email or username), JWT Bearer auth, `bcryptjs` password hashing, Helmet security headers, CORS protection, and auth rate limiting.
- **Posts & Media Uploads**: Create, edit, and delete posts with text, hashtags, and up to **4 image/video attachments** per post via Multer 2 (local `/uploads` by default, or automatic **Cloudinary** cloud storage when configured), with full lightbox preview.
- **Comments & Likes**: Optimistic post likes with animation, comment likes, create/delete comments (owner or post author), and shareable post links (`/post/:id`).
- **Real-Time Updates (Socket.IO)**:
  - Live "Show new posts" banner when other users publish
  - Live like counts and comment updates synced across clients
  - Real-time notifications (likes, comments, comment likes, follows) with toast alerts and unread badges
  - Live online user presence indicator
  - Real-time 1-on-1 Direct Messaging with image attachments & typing indicators
- **User Profiles & Social Graph**: Cover photo & avatar uploads, editable bio/location/website, Follow/Unfollow, Followers & Following lists, and Posts / Media / Saved tabs.
- **Explore & Discovery**: Search users and posts, filter by clickable trending `#hashtags`, and view suggested friends.
- **Modern Responsive UI**: Tailwind CSS with light/dark mode toggle, desktop 3-column layout, and mobile top/bottom navigation bars.

## Project Structure

```text
FriendApp/
├── package.json            # Root scripts (install:all, dev, build, seed)
├── server/                 # Node.js + Express + MongoDB + Socket.IO API
│   ├── .env.example
│   ├── uploads/            # Local uploaded images/videos
│   └── src/
│       ├── index.js
│       ├── seed.js         # Demo data seeder
│       ├── config/         # db.js, upload.js (Multer 2), cloudinary.js
│       ├── models/         # User, Post, Comment, Notification, Message
│       ├── middleware/     # JWT auth, errorHandler
│       ├── socket/         # Socket.IO server & online presence
│       ├── controllers/    # auth, user, post, comment, notification, message
│       ├── routes/         # REST endpoints
│       └── utils/          # generateToken, hashtags, notifications
└── client/                 # React + Vite + Tailwind CSS frontend
    ├── index.html
    ├── vite.config.js      # Proxies /api, /uploads, /socket.io to port 5000
    ├── tailwind.config.js
    └── src/
        ├── api/            # Axios client with JWT interceptor
        ├── context/        # AuthContext, SocketContext, ThemeContext
        ├── components/     # Sidebar, MobileNav, RightPanel, PostCard, CreatePost, etc.
        ├── pages/          # Login, Register, Home, Explore, Profile, PostDetail, Notifications, Messages
        └── utils/          # Formatting helpers
```

## Quick Start

### 1. Prerequisites
- **Node.js** 18+ (you have v24 installed)
- **MongoDB** — either:
  - Local MongoDB Community Server running at `mongodb://127.0.0.1:27017/friendapp`, **or**
  - A free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster connection string.

### 2. Install Dependencies
From the project root:

```bash
npm run install:all
```

### 3. Configure Environment
Update `server/.env` (created from `server/.env.example`):

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/friendapp
JWT_SECRET=your_long_random_secret_here
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
MAX_UPLOAD_SIZE_MB=25

# Optional: enable Cloudinary cloud media storage (otherwise local server/uploads/ is used)
# CLOUDINARY_CLOUD_NAME=your_cloud_name
# CLOUDINARY_API_KEY=your_api_key
# CLOUDINARY_API_SECRET=your_api_secret
```

When all three `CLOUDINARY_*` variables are set in `server/.env`, uploads for posts, avatars, cover photos, and chat images automatically stream to Cloudinary (and old/deleted media are cleaned up there). Leave them commented out to keep using local disk storage in `server/uploads/`.

### 4. Seed Demo Data (Recommended)
Populate sample users, posts, comments, notifications, and messages:

```bash
npm run seed
```

Demo accounts created (password for all: `password123`):
- `aarav@friendapp.dev` (`@aarav`)
- `maya@friendapp.dev` (`@maya`)
- `liam@friendapp.dev` (`@liam`)
- `sophia@friendapp.dev` (`@sophia`)

### 5. Run Both Server & Client
```bash
npm run dev
```
- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:5000/api/health

> **Tip:** Open two browser windows (or an incognito window) signed in as `@aarav` and `@maya` to see live posts, likes, comments, notifications, online indicators, and direct messages sync instantly!

## REST API Overview

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Create a new user account |
| `POST` | `/api/auth/login` | Sign in with email/username & password |
| `GET` | `/api/auth/me` | Get authenticated user |
| `GET` | `/api/users/suggestions` | Suggested friends |
| `GET` | `/api/users/search?q=` | Search users |
| `GET` | `/api/users/:username` | Fetch user profile |
| `PUT` | `/api/users/profile` | Update profile, avatar & cover photo |
| `POST` | `/api/users/:id/follow` | Follow / unfollow user |
| `GET` | `/api/users/:username/:type` | Followers or following list |
| `GET` | `/api/posts` | Paginated feed (`feed`, `tag`, `q`, `page`) |
| `GET` | `/api/posts/trending/hashtags` | Trending hashtags |
| `GET` | `/api/posts/user/:username` | User posts (`posts`, `media`, `saved`) |
| `POST` | `/api/posts` | Create post with up to 4 media files |
| `GET` | `/api/posts/:id` | Single post details |
| `PUT` | `/api/posts/:id` | Edit own post |
| `DELETE` | `/api/posts/:id` | Delete own post & comments |
| `POST` | `/api/posts/:id/like` | Toggle post like |
| `POST` | `/api/posts/:id/save` | Toggle bookmark |
| `GET` | `/api/comments/post/:postId` | Fetch comments for a post |
| `POST` | `/api/comments/post/:postId` | Add comment |
| `DELETE` | `/api/comments/:commentId` | Delete comment |
| `POST` | `/api/comments/:commentId/like` | Toggle comment like |
| `GET` | `/api/notifications` | Fetch notifications & unread count |
| `PUT` | `/api/notifications/read-all` | Mark all notifications read |
| `PUT` | `/api/notifications/:id/read` | Mark single notification read |
| `GET` | `/api/messages/conversations` | List chat conversations |
| `GET` | `/api/messages/unread-count` | Unread messages count |
| `GET` | `/api/messages/:userId` | Load chat history with user |
| `POST` | `/api/messages/:userId` | Send text or image message |

## Build for Production

```bash
npm run build
```

Production static assets are compiled to `client/dist/`.
