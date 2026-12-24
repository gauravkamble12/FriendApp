const Notification = require('../models/Notification');
const { emitToUser } = require('../socket');

async function createAndEmitNotification({ recipient, sender, type, post = null, text = '' }) {
  if (!recipient || !sender) return null;
  if (recipient.toString() === sender.toString()) return null;

  const notification = await Notification.create({
    recipient,
    sender,
    type,
    post,
    text: text.slice(0, 200),
  });

  const populated = await Notification.findById(notification._id)
    .populate('sender', 'name username avatar verified')
    .populate('post', 'content media')
    .lean();

  emitToUser(recipient.toString(), 'notification:new', populated);
  return populated;
}

module.exports = { createAndEmitNotification };
