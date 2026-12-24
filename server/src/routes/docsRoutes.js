const express = require('express');
const router = express.Router();

const spec = {
  openapi: '3.0.3',
  info: {
    title: 'FriendApp MERN Social Network API',
    version: '2.0.0',
    description:
      'Complete REST + Socket.IO API for posts, stories, polls, reactions, threaded comments, real-time chat, dual-token auth, privacy, follow requests, blocking, and reporting.',
  },
  servers: [{ url: '/api' }],
  tags: ['Auth', 'Users', 'Posts', 'Stories', 'Comments', 'Notifications', 'Messages', 'Reports'],
  endpoints: [
    ['GET', '/health', 'System', 'Health check with DB mode, media storage mode & online users'],
    ['GET', '/auth/check-username?username=', 'Auth', 'Check if a username is available'],
    ['POST', '/auth/register', 'Auth', 'Register new user + issue JWT & HttpOnly refresh cookie'],
    ['POST', '/auth/login', 'Auth', 'Sign in with email/username & password'],
    ['POST', '/auth/refresh', 'Auth', 'Rotate refresh cookie and issue new access JWT'],
    ['POST', '/auth/logout', 'Auth', 'Revoke current refresh session & clear cookie'],
    ['GET', '/auth/me', 'Auth', 'Get authenticated user profile'],
    ['POST', '/auth/verify-email', 'Auth', 'Verify email with token'],
    ['POST', '/auth/resend-verification', 'Auth', 'Resend verification email / dev preview link'],
    ['POST', '/auth/forgot-password', 'Auth', 'Request password reset link'],
    ['POST', '/auth/reset-password', 'Auth', 'Reset password with token'],
    ['PUT', '/auth/change-password', 'Auth', 'Change password & revoke other sessions'],
    ['GET', '/auth/sessions', 'Auth', 'List active device sessions'],
    ['DELETE', '/auth/sessions/:sessionId', 'Auth', 'Revoke specific session'],
    ['DELETE', '/auth/account', 'Auth', 'Permanently delete account & media'],
    ['GET', '/users/suggestions', 'Users', 'Get friend suggestions (excludes blocked)'],
    ['GET', '/users/search?q=', 'Users', 'Search users'],
    ['GET', '/users/requests', 'Users', 'List incoming follow requests'],
    ['POST', '/users/requests/:id/accept', 'Users', 'Accept follow request'],
    ['POST', '/users/requests/:id/decline', 'Users', 'Decline follow request'],
    ['GET', '/users/blocked', 'Users', 'List blocked users'],
    ['POST', '/users/:id/block', 'Users', 'Block or unblock a user'],
    ['GET', '/users/:username', 'Users', 'Fetch user profile'],
    ['PUT', '/users/profile', 'Users', 'Update profile, avatar, cover & privacy'],
    ['POST', '/users/:id/follow', 'Users', 'Follow/unfollow or send follow request'],
    ['GET', '/users/me/follow-activity', 'Users', 'Private follower/unfollower timeline, mutuals, fans & not-following-back'],
    ['DELETE', '/users/me/follow-activity', 'Users', 'Clear follow/unfollow activity history'],
    ['GET', '/posts', 'Posts', 'Paginated feed (all, following, media, polls)'],
    ['GET', '/posts/saved', 'Posts', 'List saved/bookmarked posts'],
    ['GET', '/posts/drafts', 'Posts', 'List current user private drafts (with expiry)'],
    ['POST', '/posts/:id/publish', 'Posts', 'Publish a saved draft to the live feed'],
    ['GET', '/posts/trending/hashtags', 'Posts', 'Top trending hashtags'],
    ['POST', '/posts', 'Posts', 'Create post (text, up to 4 media, optional poll)'],
    ['POST', '/posts/:id/react', 'Posts', 'React (love, like, haha, wow, fire)'],
    ['POST', '/posts/:id/poll/vote', 'Posts', 'Vote on a post poll'],
    ['POST', '/posts/:id/repost', 'Posts', 'Toggle repost'],
    ['POST', '/posts/:id/pin', 'Posts', 'Pin/unpin post to profile'],
    ['POST', '/posts/:id/save', 'Posts', 'Toggle bookmark'],
    ['GET', '/stories', 'Stories', 'List active 24h stories grouped by author'],
    ['POST', '/stories', 'Stories', 'Create text, image, or video story'],
    ['POST', '/stories/:id/view', 'Stories', 'Mark story viewed'],
    ['DELETE', '/stories/:id', 'Stories', 'Delete own story'],
    ['GET', '/comments/post/:postId', 'Comments', 'List comments & threaded replies'],
    ['POST', '/comments/post/:postId', 'Comments', 'Create comment or reply'],
    ['DELETE', '/comments/:commentId', 'Comments', 'Delete comment & child replies'],
    ['GET', '/notifications', 'Notifications', 'List notifications & unread count'],
    ['PUT', '/notifications/read-all', 'Notifications', 'Mark all read'],
    ['GET', '/messages/conversations', 'Messages', 'List active chat threads'],
    ['GET', '/messages/:userId', 'Messages', 'Get chat history & mark read'],
    ['POST', '/messages/:userId', 'Messages', 'Send text/image message'],
    ['POST', '/messages/:userId/read', 'Messages', 'Emit read receipt'],
    ['POST', '/messages/item/:messageId/react', 'Messages', 'Toggle emoji reaction on message'],
    ['DELETE', '/messages/item/:messageId', 'Messages', 'Delete own message'],
    ['POST', '/reports', 'Reports', 'Report a post, user, or comment'],
    ['GET', '/reports/mine', 'Reports', 'View submitted reports'],
    ['GET', '/ai/status', 'AI / RAG', 'Active AI engine (Gemini, OpenAI, or Local RAG) & capabilities'],
    ['GET', '/ai/post/:postId', 'AI / RAG', 'Get auto-summary, key points, topics & chunk count for a post'],
    ['POST', '/ai/analyze/:postId', 'AI / RAG', 'Re-analyze & re-index post + attached documents'],
    ['POST', '/ai/post/:postId/ask', 'AI / RAG', 'Ask RAG assistant about a specific post & attached files'],
    ['POST', '/ai/post/:postId/quiz', 'AI / RAG', 'Generate interactive MCQs & flashcards (Study Mode) from a post/file'],
    ['GET', '/ai/catch-me-up?hours=24', 'AI / RAG', 'Anti-doomscroll 30-second AI digest of recent feed highlights'],
    ['POST', '/ai/ask', 'AI / RAG', 'Global RAG assistant across all accessible posts & files (auto-persisted)'],
    ['POST', '/ai/compose', 'AI / RAG', 'AI caption & hashtag writer (polish, expand, casual, professional, hashtags)'],
    ['GET', '/ai/conversations', 'AI / RAG', 'List saved global AI chat sessions'],
    ['GET', '/ai/conversations/:id', 'AI / RAG', 'Load messages & citations for a saved AI chat'],
    ['DELETE', '/ai/conversations/:id', 'AI / RAG', 'Delete a saved AI chat session'],
  ],
};

router.get('/json', (_req, res) => res.json(spec));

router.get('/', (_req, res) => {
  const rows = spec.endpoints
    .map(
      ([method, path, tag, desc]) =>
        `<tr><td><span class="m ${method.toLowerCase()}">${method}</span></td><td><code>/api${path}</code></td><td>${tag}</td><td>${desc}</td></tr>`
    )
    .join('');

  res.type('html').send(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>FriendApp API Docs</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; margin: 0; background: #0f172a; color: #e2e8f0; }
  .wrap { max-width: 1000px; margin: 0 auto; padding: 32px 20px; }
  h1 { margin: 0 0 6px; font-size: 28px; color: #fff; }
  p { color: #94a3b8; margin: 0 0 24px; }
  a { color: #818cf8; }
  table { width: 100%; border-collapse: collapse; background: #1e293b; border-radius: 12px; overflow: hidden; }
  th, td { text-align: left; padding: 11px 14px; border-bottom: 1px solid #334155; font-size: 13px; }
  th { background: #0b1120; color: #cbd5e1; text-transform: uppercase; letter-spacing: 0.04em; font-size: 11px; }
  code { color: #c7d2fe; font-family: ui-monospace, monospace; }
  .m { display: inline-block; padding: 3px 8px; border-radius: 6px; font-weight: 700; font-size: 11px; min-width: 52px; text-align: center; }
  .get { background: #064e3b; color: #6ee7b7; }
  .post { background: #1e3a8a; color: #93c5fd; }
  .put { background: #78350f; color: #fcd34d; }
  .delete { background: #7f1d1d; color: #fca5a5; }
</style>
</head>
<body>
  <div class="wrap">
    <h1>FriendApp API Reference (v2.0)</h1>
    <p>Total endpoints: ${spec.endpoints.length} · JSON spec: <a href="/api/docs/json">/api/docs/json</a> · Health: <a href="/api/health">/api/health</a></p>
    <table>
      <thead><tr><th>Method</th><th>Endpoint</th><th>Group</th><th>Description</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>
</body>
</html>`);
});

module.exports = router;
