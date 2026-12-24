const mongoose = require('mongoose');

const REACTION_TYPES = ['like', 'love', 'haha', 'wow', 'fire'];

const mediaItemSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    type: { type: String, enum: ['image', 'video', 'document'], required: true },
    publicId: { type: String, default: '' },
    filename: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    sizeBytes: { type: Number, default: 0 },
  },
  { _id: false }
);

const aiAnalysisSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ['none', 'processing', 'ready', 'failed'],
      default: 'none',
    },
    summary: { type: String, default: '' },
    keyPoints: { type: [String], default: [] },
    topics: { type: [String], default: [] },
    engine: { type: String, default: '' },
    chunksCount: { type: Number, default: 0 },
    charCount: { type: Number, default: 0 },
    analyzedAt: { type: Date, default: null },
  },
  { _id: false }
);

const reactionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: REACTION_TYPES, required: true, default: 'love' },
  },
  { _id: false }
);

const pollOptionSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, trim: true, maxlength: 100 },
    votes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { _id: true }
);

const pollSchema = new mongoose.Schema(
  {
    question: { type: String, trim: true, maxlength: 200, default: '' },
    options: { type: [pollOptionSchema], default: [] },
    expiresAt: { type: Date, default: null },
  },
  { _id: false }
);

const postSchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    content: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    media: {
      type: [mediaItemSchema],
      default: [],
    },
    hashtags: {
      type: [String],
      default: [],
      index: true,
    },
    mentions: {
      type: [String],
      default: [],
    },
    poll: {
      type: pollSchema,
      default: null,
    },
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    reactions: {
      type: [reactionSchema],
      default: [],
    },
    reposts: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    commentsCount: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['published', 'draft'],
      default: 'published',
      index: true,
    },
    draftExpiresAt: {
      type: Date,
      default: null,
    },
    aiAnalysis: {
      type: aiAnalysisSchema,
      default: () => ({ status: 'none' }),
    },
  },
  { timestamps: true }
);

postSchema.index({ createdAt: -1 });
postSchema.index({ content: 'text' });
postSchema.index(
  { draftExpiresAt: 1 },
  { expireAfterSeconds: 0, partialFilterExpression: { status: 'draft' } }
);

module.exports = mongoose.model('Post', postSchema);
module.exports.REACTION_TYPES = REACTION_TYPES;
