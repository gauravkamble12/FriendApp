require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const morgan = require('morgan');

const connectDB = require('./config/db');
const { disconnectDB } = connectDB;
const { seedDemoData } = require('./utils/seedData');
const User = require('./models/User');
const { UPLOAD_DIR, isCloudinaryEnabled } = require('./config/upload');
const { initSocket, getOnlineUserIds } = require('./socket');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const postRoutes = require('./routes/postRoutes');
const commentRoutes = require('./routes/commentRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const messageRoutes = require('./routes/messageRoutes');
const storyRoutes = require('./routes/storyRoutes');
const reportRoutes = require('./routes/reportRoutes');
const aiRoutes = require('./routes/aiRoutes');
const docsRoutes = require('./routes/docsRoutes');

const app = express();
const server = http.createServer(app);

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

initSocket(server, allowedOrigins);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

// Serve uploaded media files
app.use('/uploads', express.static(UPLOAD_DIR));

let activeDbMode = 'mongodb';

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    database: activeDbMode,
    mediaStorage: isCloudinaryEnabled() ? 'cloudinary' : 'local',
    onlineUsers: getOnlineUserIds().length,
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/comments', commentRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/stories', storyRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/docs', docsRoutes);

app.use(notFound);
app.use(errorHandler);

const PORT = Number(process.env.PORT) || 5000;

async function start() {
  try {
    const { isMemory } = await connectDB();
    activeDbMode = isMemory ? 'in-memory' : 'mongodb';
    await User.syncIndexes().catch(() => {});

    if (isMemory && (await User.countDocuments()) === 0) {
      await seedDemoData();
      console.log('Auto-seeded demo data into embedded MongoDB (login: aarav@friendapp.dev / password123).');
    }

    server.listen(PORT, () => {
      console.log(`FriendApp API + Socket.IO listening on http://localhost:${PORT}`);
      console.log(`Database mode: ${activeDbMode}`);
      console.log(
        `Media storage mode: ${isCloudinaryEnabled() ? 'Cloudinary (cloud)' : 'Local disk (/uploads)'}`
      );
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

async function shutdown() {
  server.close(async () => {
    await disconnectDB();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

start();
