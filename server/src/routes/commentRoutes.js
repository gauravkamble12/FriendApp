const express = require('express');
const {
  getComments,
  addComment,
  deleteComment,
  toggleCommentLike,
} = require('../controllers/commentController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/post/:postId', getComments);
router.post('/post/:postId', addComment);
router.delete('/:commentId', deleteComment);
router.post('/:commentId/like', toggleCommentLike);

module.exports = router;
