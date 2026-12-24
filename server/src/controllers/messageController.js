const Message = require('../models/Message');
const User = require('../models/User');
const { emitToUser } = require('../socket');
const { persistUploadedFile, removeUploadedMedia } = require('../config/upload');
const { getBlockedUserIds } = require('../utils/privacy');

async function getConversations(req, res, next) {
  try {
    const currentId = req.user._id;
    const blockedIds = await getBlockedUserIds(req.user);

    const messages = await Message.find({
      $or: [{ sender: currentId }, { recipient: currentId }],
    })
      .sort({ createdAt: -1 })
      .populate('sender', 'name username avatar verified')
      .populate('recipient', 'name username avatar verified')
      .lean();

    const convMap = new Map();

    for (const msg of messages) {
      const other =
        msg.sender._id.toString() === currentId.toString() ? msg.recipient : msg.sender;
      const otherId = other._id.toString();

      if (blockedIds.includes(otherId)) continue;

      if (!convMap.has(otherId)) {
        convMap.set(otherId, {
          user: other,
          lastMessage: msg,
          unreadCount: 0,
        });
      }

      if (msg.recipient._id.toString() === currentId.toString() && !msg.read) {
        convMap.get(otherId).unreadCount += 1;
      }
    }

    res.json({ conversations: Array.from(convMap.values()) });
  } catch (err) {
    next(err);
  }
}

async function getMessagesWithUser(req, res, next) {
  try {
    const otherId = req.params.userId;
    const currentId = req.user._id;

    const otherUser = await User.findById(otherId).select('name username avatar verified').lean();
    if (!otherUser) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const messages = await Message.find({
      $or: [
        { sender: currentId, recipient: otherId },
        { sender: otherId, recipient: currentId },
      ],
    })
      .sort({ createdAt: 1 })
      .lean();

    const unreadResult = await Message.updateMany(
      { sender: otherId, recipient: currentId, read: false },
      { read: true, readAt: new Date() }
    );

    if (unreadResult.modifiedCount > 0) {
      emitToUser(otherId.toString(), 'message:read', {
        by: currentId.toString(),
        readAt: new Date().toISOString(),
      });
    }

    res.json({ user: otherUser, messages });
  } catch (err) {
    next(err);
  }
}

async function sendMessage(req, res, next) {
  try {
    const recipientId = req.params.userId;
    const blockedIds = await getBlockedUserIds(req.user);
    if (blockedIds.includes(recipientId)) {
      return res.status(403).json({ message: 'You cannot message this user.' });
    }

    const text = String(req.body.text || '').trim();
    let mediaUrl = '';
    let mediaPublicId = '';
    if (req.file) {
      const uploaded = await persistUploadedFile(req.file, 'friendapp/messages');
      mediaUrl = uploaded.url;
      mediaPublicId = uploaded.publicId;
    }

    if (!text && !mediaUrl) {
      return res.status(400).json({ message: 'Message cannot be empty.' });
    }

    const recipient = await User.findById(recipientId).select('_id');
    if (!recipient) {
      return res.status(404).json({ message: 'Recipient not found.' });
    }

    const message = await Message.create({
      sender: req.user._id,
      recipient: recipientId,
      text,
      mediaUrl,
      mediaPublicId,
    });

    const populated = await Message.findById(message._id)
      .populate('sender', 'name username avatar verified')
      .populate('recipient', 'name username avatar verified')
      .lean();

    emitToUser(recipientId.toString(), 'message:new', populated);
    emitToUser(req.user._id.toString(), 'message:new', populated);

    res.status(201).json({ message: populated });
  } catch (err) {
    next(err);
  }
}

async function reactToMessage(req, res, next) {
  try {
    const emoji = String(req.body.emoji || '').trim().slice(0, 8);
    if (!emoji) {
      return res.status(400).json({ message: 'Emoji is required.' });
    }

    const message = await Message.findById(req.params.messageId);
    if (!message) {
      return res.status(404).json({ message: 'Message not found.' });
    }

    const userIdStr = req.user._id.toString();
    const isParticipant =
      message.sender.toString() === userIdStr || message.recipient.toString() === userIdStr;
    if (!isParticipant) {
      return res.status(403).json({ message: 'Not authorized.' });
    }

    const existingIdx = (message.reactions || []).findIndex(
      (r) => r.user.toString() === userIdStr
    );
    if (existingIdx >= 0 && message.reactions[existingIdx].emoji === emoji) {
      message.reactions.splice(existingIdx, 1);
    } else if (existingIdx >= 0) {
      message.reactions[existingIdx].emoji = emoji;
    } else {
      message.reactions.push({ user: req.user._id, emoji });
    }

    await message.save();
    const payload = {
      messageId: message._id.toString(),
      reactions: message.reactions,
    };

    emitToUser(message.sender.toString(), 'message:reacted', payload);
    emitToUser(message.recipient.toString(), 'message:reacted', payload);

    res.json(payload);
  } catch (err) {
    next(err);
  }
}

async function deleteMessage(req, res, next) {
  try {
    const message = await Message.findById(req.params.messageId);
    if (!message) {
      return res.status(404).json({ message: 'Message not found.' });
    }
    if (message.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can only delete your own messages.' });
    }

    if (message.mediaUrl) {
      await removeUploadedMedia({
        url: message.mediaUrl,
        publicId: message.mediaPublicId,
        type: 'image',
      });
    }

    const senderId = message.sender.toString();
    const recipientId = message.recipient.toString();
    await message.deleteOne();

    emitToUser(senderId, 'message:deleted', { messageId: message._id.toString() });
    emitToUser(recipientId, 'message:deleted', { messageId: message._id.toString() });

    res.json({ message: 'Message deleted.' });
  } catch (err) {
    next(err);
  }
}

async function markConversationRead(req, res, next) {
  try {
    const otherId = req.params.userId;
    const readAt = new Date();
    const result = await Message.updateMany(
      { sender: otherId, recipient: req.user._id, read: false },
      { read: true, readAt }
    );
    if (result.modifiedCount > 0) {
      emitToUser(otherId, 'message:read', {
        by: req.user._id.toString(),
        readAt: readAt.toISOString(),
      });
    }
    res.json({ marked: result.modifiedCount });
  } catch (err) {
    next(err);
  }
}

async function getUnreadCount(req, res, next) {
  try {
    const unreadCount = await Message.countDocuments({
      recipient: req.user._id,
      read: false,
    });
    res.json({ unreadCount });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getConversations,
  getMessagesWithUser,
  sendMessage,
  reactToMessage,
  deleteMessage,
  markConversationRead,
  getUnreadCount,
};
