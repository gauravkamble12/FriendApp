const express = require('express');
const rateLimit = require('express-rate-limit');
const {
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
} = require('../controllers/authController');
const { protect } = require('../middleware/auth');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 80,
  message: { message: 'Too many authentication attempts. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

router.get('/check-username', checkUsername);
router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/google', authLimiter, googleAuth);
router.post('/phone/send-otp', authLimiter, sendPhoneOtp);
router.post('/phone/verify-otp', authLimiter, verifyPhoneOtp);
router.post('/refresh', refreshSession);
router.post('/logout', logout);
router.post('/verify-email', verifyEmail);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);

router.use(protect);
router.get('/me', getMe);
router.post('/resend-verification', resendVerification);
router.put('/change-password', changePassword);
router.get('/sessions', getSessions);
router.delete('/sessions/:sessionId', revokeSession);
router.delete('/sessions', revokeAllOtherSessions);
router.delete('/account', deleteAccount);

module.exports = router;
