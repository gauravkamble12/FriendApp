const express = require('express');
const {
  getProfile,
  updateProfile,
  toggleFollow,
  getFollowRequests,
  acceptFollowRequest,
  declineFollowRequest,
  toggleBlockUser,
  getBlockedUsers,
  getSuggestions,
  dismissSuggestion,
  resetDismissedSuggestions,
  getFollowActivity,
  clearFollowActivity,
  searchUsers,
  getFollowList,
} = require('../controllers/userController');
const { protect } = require('../middleware/auth');
const { uploadImage } = require('../config/upload');

const router = express.Router();

router.use(protect);

router.get('/suggestions', getSuggestions);
router.post('/suggestions/reset', resetDismissedSuggestions);
router.post('/suggestions/:id/dismiss', dismissSuggestion);
router.get('/me/follow-activity', getFollowActivity);
router.delete('/me/follow-activity', clearFollowActivity);
router.get('/search', searchUsers);
router.get('/requests', getFollowRequests);
router.post('/requests/:id/accept', acceptFollowRequest);
router.post('/requests/:id/decline', declineFollowRequest);
router.get('/blocked', getBlockedUsers);
router.post('/:id/block', toggleBlockUser);
router.put(
  '/profile',
  uploadImage.fields([
    { name: 'avatar', maxCount: 1 },
    { name: 'coverImage', maxCount: 1 },
  ]),
  updateProfile
);
router.post('/:id/follow', toggleFollow);
router.get('/:username/:type', getFollowList);
router.get('/:username', getProfile);

module.exports = router;
