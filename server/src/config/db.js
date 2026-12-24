const dns = require('dns');
const mongoose = require('mongoose');

let memoryServer = null;

function ensureSrvDns(uri) {
  if (!uri.startsWith('mongodb+srv://')) return;
  const servers = dns.getServers();
  if (servers.length === 0 || servers.every((s) => s === '127.0.0.1' || s === '::1')) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
}

async function connectWithMemoryServer() {
  const { MongoMemoryServer } = require('mongodb-memory-server');
  console.log('Starting embedded MongoDB dev server (in-memory)...');
  memoryServer = await MongoMemoryServer.create({
    instance: { dbName: 'friendapp' },
  });
  const uri = memoryServer.getUri();
  const conn = await mongoose.connect(uri);
  console.log(`Embedded MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  return { conn, isMemory: true };
}

async function connectDB() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/friendapp';
  mongoose.set('strictQuery', true);

  if (process.env.USE_IN_MEMORY_DB === 'true') {
    return connectWithMemoryServer();
  }

  try {
    ensureSrvDns(uri);
    const conn = await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
    console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    return { conn, isMemory: false };
  } catch (err) {
    const isDev = process.env.NODE_ENV !== 'production';
    const isLocalUri = uri.includes('127.0.0.1') || uri.includes('localhost');

    if (isDev && isLocalUri) {
      console.warn(
        `Local MongoDB unavailable (${err.message}). Falling back to embedded MongoDB dev server...`
      );
      return connectWithMemoryServer();
    }
    throw err;
  }
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = connectDB;
module.exports.disconnectDB = disconnectDB;
