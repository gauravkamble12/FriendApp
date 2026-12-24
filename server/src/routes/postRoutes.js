const express = require('express');
const {
  getFeed,
  getPostById,
  getUserPosts,
  getSavedPosts,
  getDrafts,
  publishDraft,
  createPost,
  updatePost,
  deletePost,
  toggleLike,
  toggleReaction,
  votePoll,
  toggleRepost,
  togglePinPost,
  toggleSave,
  getTrendingHashtags,
} = require('../controllers/postController');
const { protect } = require('../middleware/auth');
const { upload } = require('../config/upload');

const router = express.Router();

router.use(protect);

router.get('/', getFeed);
router.get('/saved', getSavedPosts);
router.get('/drafts', getDrafts);
router.get('/trending/hashtags', getTrendingHashtags);
router.get('/user/:username', getUserPosts);
router.post('/', upload.array('media', 4), createPost);
router.get('/:id', getPostById);
router.put('/:id', updatePost);
router.delete('/:id', deletePost);
router.post('/:id/publish', publishDraft);
router.post('/:id/like', toggleLike);
router.post('/:id/react', toggleReaction);
router.post('/:id/poll/vote', votePoll);
router.post('/:id/repost', toggleRepost);
router.post('/:id/pin', togglePinPost);
router.post('/:id/save', toggleSave);

module.exports = router;
