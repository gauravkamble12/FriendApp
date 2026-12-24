const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

let ioInstance = null;
// Map userId -> Set of socketIds (supports multiple tabs per user)
const onlineUsers = new Map();

function initSocket(httpServer, allowedOrigins) {
  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        return next(new Error('Authentication token required'));
      }
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.id;
      next();
    } catch (_err) {
      next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.userId;

    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }
    onlineUsers.get(userId).add(socket.id);
    socket.join(`user:${userId}`);

    io.emit('users:online', Array.from(onlineUsers.keys()));

    socket.on('typing:start', ({ to }) => {
      if (to) {
        io.to(`user:${to}`).emit('typing:start', { from: userId });
      }
    });

    socket.on('typing:stop', ({ to }) => {
      if (to) {
        io.to(`user:${to}`).emit('typing:stop', { from: userId });
      }
    });

    socket.on('disconnect', () => {
      const sockets = onlineUsers.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineUsers.delete(userId);
        }
      }
      io.emit('users:online', Array.from(onlineUsers.keys()));
    });
  });

  ioInstance = io;
  return io;
}

function getIO() {
  return ioInstance;
}

function emitToAll(event, payload) {
  if (ioInstance) {
    ioInstance.emit(event, payload);
  }
}

function emitToUser(userId, event, payload) {
  if (ioInstance && userId) {
    ioInstance.to(`user:${userId}`).emit(event, payload);
  }
}

function getOnlineUserIds() {
  return Array.from(onlineUsers.keys());
}

module.exports = {
  initSocket,
  getIO,
  emitToAll,
  emitToUser,
  getOnlineUserIds,
};
