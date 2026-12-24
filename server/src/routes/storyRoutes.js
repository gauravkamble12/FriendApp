const express = require('express');
const { getStories, createStory, viewStory, deleteStory } = require('../controllers/storyController');
const { protect } = require('../middleware/auth');
const { upload } = require('../config/upload');

const router = express.Router();

router.use(protect);

router.get('/', getStories);
router.post('/', upload.single('media'), createStory);
router.post('/:id/view', viewStory);
router.delete('/:id', deleteStory);

module.exports = router;
