const crypto = require('crypto');
const User = require('../models/User');
const Session = require('../models/Session');
const PhoneOtp = require('../models/PhoneOtp');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Notification = require('../models/Notification');
const Message = require('../models/Message');
const Story = require('../models/Story');
const FollowEvent = require('../models/FollowEvent');
const { removeUploadedMedia } = require('../config/upload');
const { sendEmail } = require('../utils/mailer');
const {
  REFRESH_DAYS,
  generateAccessToken,
  generateOpaqueToken,
  hashToken,
  getRefreshCookieOptions,
} = require('../utils/tokens');

function normalizePhone(raw) {
  const cleaned = String(raw || '').trim().replace(/[\s()-]/g, '');
  if (!/^\+?\d{10,15}$/.test(cleaned)) return null;
  return cleaned;
}

async function generateUniqueUsername(base) {
  const sanitized = String(base || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '')
    .slice(0, 20);
  const root = sanitized.length >= 3 ? sanitized : `user_${sanitized || 'app'}`;
  let candidate = root;
  for (let i = 0; i < 6; i += 1) {
    const exists = await User.exists({ username: candidate });
    if (!exists) return candidate;
    candidate = `${root.slice(0, 22)}_${crypto.randomInt(100, 9999)}`;
  }
  return `user_${Date.now().toString(36)}`;
}

async function sendSmsOtp(phone, otp) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const apiKeySid = process.env.TWILIO_API_KEY_SID;
  const apiKeySecret = process.env.TWILIO_API_KEY_SECRET;
  const from = process.env.TWILIO_PHONE_NUMBER;

  const authUser = apiKeySid && apiKeySecret ? apiKeySid : accountSid;
  const authPass = apiKeySid && apiKeySecret ? apiKeySecret : authToken;

  if (!accountSid || !authUser || !authPass || !from) {
    console.log(`[FriendApp SMS Dev] OTP for ${phone}: ${otp}`);
    return { delivered: false, devPreview: true };
  }

  const body = new URLSearchParams({
    To: phone.startsWith('+') ? phone : `+${phone}`,
    From: from,
    Body: `Your FriendApp verification code is ${otp}. It expires in 10 minutes.`,
  });

  const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${authUser}:${authPass}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`SMS delivery failed: ${errText}`);
  }
  return { delivered: true, devPreview: false };
}

function getClientUrl() {
  return (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim();
}

async function createSessionAndTokens(user, req, res) {
  const rawRefresh = generateOpaqueToken();
  const tokenHash = hashToken(rawRefresh);
  const expiresAt = new Date(Date.now() + REFRESH_DAYS * 24 * 60 * 60 * 1000);

  const session = await Session.create({
    user: user._id,
    tokenHash,
    userAgent: String(req.headers['user-agent'] || 'Browser').slice(0, 300),
    ipAddress: String(req.ip || req.socket?.remoteAddress || '').slice(0, 100),
    expiresAt,
  });

  res.cookie('friendapp_refresh', rawRefresh, getRefreshCookieOptions());
  const token = generateAccessToken(user._id, session._id.toString());
  return { token, session };
}

async function sendVerificationEmail(user) {
  const rawToken = generateOpaqueToken();
  user.emailVerificationToken = hashToken(rawToken);
  user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await user.save();

  const verifyUrl = `${getClientUrl()}/verify-email?token=${rawToken}`;
  const result = await sendEmail({
    to: user.email,
    subject: 'Verify your FriendApp email',
    text: `Hi ${user.name},\n\nVerify your FriendApp email by visiting:\n${verifyUrl}\n\nThis link expires in 24 hours.`,
    html: `<p>Hi ${user.name},</p><p>Verify your FriendApp email by clicking <a href="${verifyUrl}">Verify Email</a>.</p><p>This link expires in 24 hours.</p>`,
  });

  return {
    verifyUrl: result.devPreview ? verifyUrl : null,
    delivered: result.delivered,
  };
}

async function checkUsername(req, res, next) {
  try {
    const username = String(req.query.username || '').trim().toLowerCase();
    if (!username || username.length < 3) {
      return res.json({ available: false, reason: 'At least 3 characters required.' });
    }
    if (!/^[a-z0-9_.-]+$/.test(username)) {
      return res.json({
        available: false,
        reason: 'Only letters, numbers, dots, underscores, and hyphens allowed.',
      });
    }
    const existing = await User.exists({ username });
    res.json({ available: !existing, reason: existing ? 'Already taken.' : '' });
  } catch (err) {
    next(err);
  }
}

async function register(req, res, next) {
  try {
    const { name, username, email, password } = req.body;

    if (!name || !username || !email || !password) {
      return res.status(400).json({ message: 'All fields are required.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const normalizedUsername = String(username).trim().toLowerCase();

    const existing = await User.findOne({
      $or: [{ email: normalizedEmail }, { username: normalizedUsername }],
    });

    if (existing) {
      const field = existing.email === normalizedEmail ? 'email' : 'username';
      return res.status(409).json({ message: `That ${field} is already taken.` });
    }

    const user = await User.create({
      name: String(name).trim(),
      username: normalizedUsername,
      email: normalizedEmail,
      password,
      emailVerified: false,
    });

    const verification = await sendVerificationEmail(user);
    const { token } = await createSessionAndTokens(user, req, res);

    res.status(201).json({
      token,
      user: user.toSafeObject(),
      ...(verification.verifyUrl ? { devVerifyUrl: verification.verifyUrl } : {}),
    });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { identifier, email, password } = req.body;
    const loginKey = String(identifier || email || '').trim().toLowerCase();

    if (!loginKey || !password) {
      return res.status(400).json({ message: 'Please enter your email/username and password.' });
    }

    const phoneCandidate = normalizePhone(identifier || email);
    const orFilters = [{ email: loginKey }, { username: loginKey }];
    if (phoneCandidate) orFilters.push({ phone: phoneCandidate });

    const user = await User.findOne({ $or: orFilters }).select('+password');

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid credentials.' });
    }

    user.lastSeen = new Date();
    await user.save();

    const { token } = await createSessionAndTokens(user, req, res);
    res.json({ token, user: user.toSafeObject() });
  } catch (err) {
    next(err);
  }
}

async function refreshSession(req, res, next) {
  try {
    const rawRefresh = req.cookies?.friendapp_refresh;
    if (!rawRefresh) {
      return res.status(401).json({ message: 'No refresh session found.' });
    }

    const tokenHash = hashToken(rawRefresh);
    const session = await Session.findOne({
      tokenHash,
      expiresAt: { $gt: new Date() },
    });

    if (!session) {
      res.clearCookie('friendapp_refresh', { path: '/api/auth' });
      return res.status(401).json({ message: 'Session expired. Please sign in again.' });
    }

    const user = await User.findById(session.user);
    if (!user) {
      await session.deleteOne();
      res.clearCookie('friendapp_refresh', { path: '/api/auth' });
      return res.status(401).json({ message: 'Account no longer exists.' });
    }

    // Rotate refresh token
    const nextRefresh = generateOpaqueToken();
    session.tokenHash = hashToken(nextRefresh);
    session.lastUsedAt = new Date();
    session.expiresAt = new Date(Date.now() + REFRESH_DAYS * 24 * 60 * 60 * 1000);
    await session.save();

    res.cookie('friendapp_refresh', nextRefresh, getRefreshCookieOptions());
    const token = generateAccessToken(user._id, session._id.toString());

    res.json({ token, user: user.toSafeObject() });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    const rawRefresh = req.cookies?.friendapp_refresh;
    if (rawRefresh) {
      await Session.deleteOne({ tokenHash: hashToken(rawRefresh) });
    }
    res.clearCookie('friendapp_refresh', { path: '/api/auth' });
    res.json({ message: 'Signed out successfully.' });
  } catch (err) {
    next(err);
  }
}

async function getMe(req, res, next) {
  try {
    res.json({ user: req.user.toSafeObject(), currentSessionId: req.sessionId || '' });
  } catch (err) {
    next(err);
  }
}

async function verifyEmail(req, res, next) {
  try {
    const rawToken = String(req.body.token || req.query.token || '').trim();
    if (!rawToken) {
      return res.status(400).json({ message: 'Verification token is missing.' });
    }

    const tokenHash = hashToken(rawToken);
    const user = await User.findOne({
      emailVerificationToken: tokenHash,
      emailVerificationExpires: { $gt: new Date() },
    }).select('+emailVerificationToken +emailVerificationExpires');

    if (!user) {
      return res.status(400).json({ message: 'Verification link is invalid or expired.' });
    }

    user.emailVerified = true;
    user.emailVerificationToken = null;
    user.emailVerificationExpires = null;
    await user.save();

    res.json({ message: 'Email verified successfully!', user: user.toSafeObject() });
  } catch (err) {
    next(err);
  }
}

async function resendVerification(req, res, next) {
  try {
    const user = req.user;
    if (user.emailVerified) {
      return res.json({ message: 'Your email is already verified.' });
    }
    const verification = await sendVerificationEmail(user);
    res.json({
      message: verification.delivered
        ? 'Verification email sent! Check your inbox.'
        : 'Dev mode: use the link below to verify your email.',
      ...(verification.verifyUrl ? { devVerifyUrl: verification.verifyUrl } : {}),
    });
  } catch (err) {
    next(err);
  }
}

async function forgotPassword(req, res, next) {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ message: 'Please enter your email address.' });
    }

    const user = await User.findOne({ email }).select('+passwordResetToken +passwordResetExpires');
    if (!user) {
      return res.json({
        message: 'If an account matches that email, a password reset link has been sent.',
      });
    }

    const rawToken = generateOpaqueToken();
    user.passwordResetToken = hashToken(rawToken);
    user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    const resetUrl = `${getClientUrl()}/reset-password?token=${rawToken}`;
    const result = await sendEmail({
      to: user.email,
      subject: 'Reset your FriendApp password',
      text: `Reset your password here (valid for 1 hour):\n${resetUrl}`,
      html: `<p>Click <a href="${resetUrl}">Reset Password</a> to set a new password. Valid for 1 hour.</p>`,
    });

    res.json({
      message: 'If an account matches that email, a password reset link has been sent.',
      ...(result.devPreview ? { devResetUrl: resetUrl } : {}),
    });
  } catch (err) {
    next(err);
  }
}

async function resetPassword(req, res, next) {
  try {
    const { token, password } = req.body;
    if (!token || !password) {
      return res.status(400).json({ message: 'Token and new password are required.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    const user = await User.findOne({
      passwordResetToken: hashToken(token),
      passwordResetExpires: { $gt: new Date() },
    }).select('+password +passwordResetToken +passwordResetExpires');

    if (!user) {
      return res.status(400).json({ message: 'Reset link is invalid or expired.' });
    }

    user.password = password;
    user.passwordResetToken = null;
    user.passwordResetExpires = null;
    await user.save();

    // Invalidate all existing sessions after password reset
    await Session.deleteMany({ user: user._id });
    res.clearCookie('friendapp_refresh', { path: '/api/auth' });

    res.json({ message: 'Password reset successful! Please sign in with your new password.' });
  } catch (err) {
    next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Both current and new password are required.' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters.' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!(await user.comparePassword(currentPassword))) {
      return res.status(401).json({ message: 'Current password is incorrect.' });
    }

    user.password = newPassword;
    await user.save();

    // Revoke other sessions, keep current one active
    if (req.sessionId) {
      await Session.deleteMany({ user: user._id, _id: { $ne: req.sessionId } });
    }

    res.json({ message: 'Password updated successfully!' });
  } catch (err) {
    next(err);
  }
}

async function getSessions(req, res, next) {
  try {
    const sessions = await Session.find({
      user: req.user._id,
      expiresAt: { $gt: new Date() },
    })
      .sort({ lastUsedAt: -1 })
      .select('userAgent ipAddress lastUsedAt createdAt')
      .lean();

    res.json({
      sessions: sessions.map((s) => ({
        ...s,
        isCurrent: s._id.toString() === (req.sessionId || ''),
      })),
    });
  } catch (err) {
    next(err);
  }
}

async function revokeSession(req, res, next) {
  try {
    const deleted = await Session.findOneAndDelete({
      _id: req.params.sessionId,
      user: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ message: 'Session not found.' });
    }
    res.json({ message: 'Session revoked.' });
  } catch (err) {
    next(err);
  }
}

async function revokeAllOtherSessions(req, res, next) {
  try {
    await Session.deleteMany({
      user: req.user._id,
      ...(req.sessionId ? { _id: { $ne: req.sessionId } } : {}),
    });
    res.json({ message: 'Signed out of all other devices.' });
  } catch (err) {
    next(err);
  }
}

async function deleteAccount(req, res, next) {
  try {
    const { password } = req.body;
    if (!password) {
      return res.status(400).json({ message: 'Please confirm your password to delete your account.' });
    }

    const user = await User.findById(req.user._id).select('+password +avatarPublicId +coverPublicId');
    if (!(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Password is incorrect.' });
    }

    const userPosts = await Post.find({ author: user._id }).lean();
    const mediaDeletes = [];
    userPosts.forEach((p) => {
      (p.media || []).forEach((m) => mediaDeletes.push(removeUploadedMedia(m)));
    });
    if (user.avatar) mediaDeletes.push(removeUploadedMedia({ url: user.avatar, publicId: user.avatarPublicId, type: 'image' }));
    if (user.coverImage) mediaDeletes.push(removeUploadedMedia({ url: user.coverImage, publicId: user.coverPublicId, type: 'image' }));

    const userStories = await Story.find({ author: user._id }).lean();
    userStories.forEach((s) => {
      if (s.mediaUrl) mediaDeletes.push(removeUploadedMedia({ url: s.mediaUrl, publicId: s.mediaPublicId, type: s.type }));
    });

    await Promise.allSettled(mediaDeletes);

    const postIds = userPosts.map((p) => p._id);
    await Promise.all([
      Comment.deleteMany({ $or: [{ author: user._id }, { post: { $in: postIds } }] }),
      Post.deleteMany({ author: user._id }),
      Post.updateMany({}, { $pull: { likes: user._id, reposts: user._id, reactions: { user: user._id } } }),
      Story.deleteMany({ author: user._id }),
      Notification.deleteMany({ $or: [{ recipient: user._id }, { sender: user._id }] }),
      FollowEvent.deleteMany({ $or: [{ user: user._id }, { actor: user._id }] }),
      Message.deleteMany({ $or: [{ sender: user._id }, { recipient: user._id }] }),
      User.updateMany({}, { $pull: { followers: user._id, following: user._id, savedPosts: { $in: postIds } } }),
      Session.deleteMany({ user: user._id }),
      user.deleteOne(),
    ]);

    res.clearCookie('friendapp_refresh', { path: '/api/auth' });
    res.json({ message: 'Account deleted permanently.' });
  } catch (err) {
    next(err);
  }
}

async function googleAuth(req, res, next) {
  try {
    const { credential } = req.body;
    if (!credential) {
      return res.status(400).json({ message: 'Google credential token is required.' });
    }

    const resp = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );
    if (!resp.ok) {
      return res.status(401).json({ message: 'Invalid Google sign-in token.' });
    }

    const payload = await resp.json();
    const expectedClientId = process.env.GOOGLE_CLIENT_ID;
    if (expectedClientId && payload.aud !== expectedClientId) {
      return res.status(401).json({ message: 'Google token audience mismatch.' });
    }
    if (!payload.email || (payload.email_verified !== 'true' && payload.email_verified !== true)) {
      return res.status(401).json({ message: 'Google account email is not verified.' });
    }

    const normalizedEmail = String(payload.email).trim().toLowerCase();
    let user = await User.findOne({
      $or: [{ googleId: payload.sub }, { email: normalizedEmail }],
    });

    if (user) {
      if (!user.googleId) user.googleId = payload.sub;
      if (!user.emailVerified) user.emailVerified = true;
      if (!user.avatar && payload.picture) user.avatar = payload.picture;
      user.lastSeen = new Date();
      await user.save();
    } else {
      const username = await generateUniqueUsername(
        payload.email.split('@')[0] || payload.name || 'friend'
      );
      user = await User.create({
        name: String(payload.name || username).trim().slice(0, 60),
        username,
        email: normalizedEmail,
        googleId: payload.sub,
        avatar: payload.picture || '',
        emailVerified: true,
      });
    }

    const { token } = await createSessionAndTokens(user, req, res);
    res.json({ token, user: user.toSafeObject() });
  } catch (err) {
    next(err);
  }
}

async function sendPhoneOtp(req, res, next) {
  try {
    const phone = normalizePhone(req.body.phone);
    if (!phone) {
      return res.status(400).json({
        message: 'Please enter a valid mobile number (10–15 digits, e.g. +919876543210).',
      });
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    await PhoneOtp.findOneAndUpdate(
      { phone },
      {
        phone,
        otpHash: hashToken(otp),
        attempts: 0,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
      { upsert: true, new: true }
    );

    const sms = await sendSmsOtp(phone, otp);
    res.json({
      message: sms.delivered
        ? 'Verification code sent to your mobile number.'
        : 'Verification code generated (SMS provider not configured).',
      ...(sms.devPreview ? { devOtp: otp } : {}),
    });
  } catch (err) {
    next(err);
  }
}

async function verifyPhoneOtp(req, res, next) {
  try {
    const phone = normalizePhone(req.body.phone);
    const otp = String(req.body.otp || '').trim();
    const name = String(req.body.name || '').trim();

    if (!phone || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({ message: 'Valid mobile number and 6-digit OTP are required.' });
    }

    const record = await PhoneOtp.findOne({ phone });
    if (!record || record.expiresAt <= new Date()) {
      if (record) await record.deleteOne();
      return res.status(401).json({ message: 'OTP expired or not found. Please request a new code.' });
    }

    if (record.attempts >= 5) {
      await record.deleteOne();
      return res.status(429).json({ message: 'Too many invalid attempts. Please request a new code.' });
    }

    if (hashToken(otp) !== record.otpHash) {
      record.attempts += 1;
      await record.save();
      return res.status(401).json({ message: 'Invalid verification code.' });
    }

    await record.deleteOne();

    let user = await User.findOne({ phone });
    if (user) {
      user.phoneVerified = true;
      user.lastSeen = new Date();
      await user.save();
    } else {
      const username = await generateUniqueUsername(`user_${phone.slice(-4)}`);
      user = await User.create({
        name: (name || `User ${phone.slice(-4)}`).slice(0, 60),
        username,
        phone,
        phoneVerified: true,
      });
    }

    const { token } = await createSessionAndTokens(user, req, res);
    res.json({ token, user: user.toSafeObject() });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  checkUsername,
  register,
  login,
  googleAuth,
  sendPhoneOtp,
  verifyPhoneOtp,
  refreshSession,
  logout,
  getMe,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  changePassword,
  getSessions,
  revokeSession,
  revokeAllOtherSessions,
  deleteAccount,
};
