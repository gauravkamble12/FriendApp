const mongoose = require('mongoose');

const followEventSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: {
      type: String,
      enum: ['followed', 'unfollowed'],
      required: true,
    },
  },
  { timestamps: true }
);

followEventSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('FollowEvent', followEventSchema);
