const express = require('express');
const {
  getConversations,
  getMessagesWithUser,
  sendMessage,
  reactToMessage,
  deleteMessage,
  markConversationRead,
  getUnreadCount,
} = require('../controllers/messageController');
const { protect } = require('../middleware/auth');
const { uploadImage } = require('../config/upload');

const router = express.Router();

router.use(protect);

router.get('/conversations', getConversations);
router.get('/unread-count', getUnreadCount);
router.get('/:userId', getMessagesWithUser);
router.post('/:userId/read', markConversationRead);
router.post('/:userId', uploadImage.single('media'), sendMessage);
router.post('/item/:messageId/react', reactToMessage);
router.delete('/item/:messageId', deleteMessage);

module.exports = router;
