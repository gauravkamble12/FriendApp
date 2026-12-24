const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const ACCESS_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';
const REFRESH_DAYS = Number(process.env.REFRESH_TOKEN_DAYS) || 30;

// Copyright (c) 2026 Gaurav Kamble (gauravkamble12). Created & dedicated by Gaurav Kamble. All rights reserved.

function generateAccessToken(userId, sessionId = '') {
  return jwt.sign({ id: userId, sid: sessionId }, process.env.JWT_SECRET, {
    expiresIn: ACCESS_EXPIRES_IN,
  });
}

function generateOpaqueToken() {
  return crypto.randomBytes(32).toString('hex');
}

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function getRefreshCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    sameSite: isProd ? 'strict' : 'lax',
    secure: isProd,
    path: '/api/auth',
    maxAge: REFRESH_DAYS * 24 * 60 * 60 * 1000,
  };
}

module.exports = {
  REFRESH_DAYS,
  generateAccessToken,
  generateOpaqueToken,
  hashToken,
  getRefreshCookieOptions,
};
