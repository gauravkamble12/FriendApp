const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  getAiStatus,
  analyzePost,
  getPostAnalysis,
  askPostAssistant,
  askGlobalAssistant,
  composePostCaption,
  getConversations,
  getConversationById,
  deleteConversation,
  getCatchMeUp,
  getPostQuiz,
} = require('../controllers/aiController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: { message: 'AI rate limit reached. Please wait a bit before asking again.' },
  standardHeaders: true,
  legacyHeaders: false,
});

router.get('/status', getAiStatus);
router.get('/catch-me-up', aiLimiter, getCatchMeUp);
router.post('/compose', aiLimiter, composePostCaption);
router.get('/conversations', getConversations);
router.get('/conversations/:id', getConversationById);
router.delete('/conversations/:id', deleteConversation);
router.get('/post/:postId', getPostAnalysis);
router.post('/analyze/:postId', aiLimiter, analyzePost);
router.post('/post/:postId/ask', aiLimiter, askPostAssistant);
router.post('/post/:postId/quiz', aiLimiter, getPostQuiz);
router.post('/ask', aiLimiter, askGlobalAssistant);

module.exports = router;
