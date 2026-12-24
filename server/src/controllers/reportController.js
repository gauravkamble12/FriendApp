const Report = require('../models/Report');

async function createReport(req, res, next) {
  try {
    const { targetType, targetId, reason, details } = req.body;
    if (!targetType || !targetId || !reason) {
      return res.status(400).json({ message: 'targetType, targetId, and reason are required.' });
    }

    const existing = await Report.findOne({
      reporter: req.user._id,
      targetType,
      targetId,
      status: 'open',
    });

    if (existing) {
      return res.status(409).json({ message: 'You have already reported this item.' });
    }

    const report = await Report.create({
      reporter: req.user._id,
      targetType,
      targetId,
      reason,
      details: String(details || '').trim().slice(0, 500),
    });

    res.status(201).json({ message: 'Report submitted. Thank you for keeping FriendApp safe.', report });
  } catch (err) {
    next(err);
  }
}

async function getMyReports(req, res, next) {
  try {
    const reports = await Report.find({ reporter: req.user._id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    res.json({ reports });
  } catch (err) {
    next(err);
  }
}

module.exports = { createReport, getMyReports };
