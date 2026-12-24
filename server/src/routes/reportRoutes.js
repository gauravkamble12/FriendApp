const express = require('express');
const { createReport, getMyReports } = require('../controllers/reportController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);
router.post('/', createReport);
router.get('/mine', getMyReports);

module.exports = router;
