const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: 60,
    },
    username: {
      type: String,
      required: [true, 'Username is required'],
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 30,
      match: [
        /^[a-z0-9_.-]+$/,
        'Username can only contain letters, numbers, dots, underscores, and hyphens',
      ],
    },
    email: {
      type: String,
      required: [
        function () {
          return !this.phone && !this.googleId;
        },
        'Email is required',
      ],
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address'],
    },
    phone: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    phoneVerified: {
      type: Boolean,
      default: false,
    },
    googleId: {
      type: String,
      unique: true,
      sparse: true,
    },
    password: {
      type: String,
      required: [
        function () {
          return !this.phone && !this.googleId;
        },
        'Password is required',
      ],
      minlength: 6,
      select: false,
    },
    avatar: {
      type: String,
      default: '',
    },
    avatarPublicId: {
      type: String,
      default: '',
      select: false,
    },
    coverImage: {
      type: String,
      default: '',
    },
    coverPublicId: {
      type: String,
      default: '',
      select: false,
    },
    bio: {
      type: String,
      default: '',
      maxlength: 200,
    },
    location: {
      type: String,
      default: '',
      maxlength: 80,
    },
    website: {
      type: String,
      default: '',
      maxlength: 120,
    },
    verified: {
      type: Boolean,
      default: false,
    },
    // Real auth & account security fields
    emailVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationToken: {
      type: String,
      default: null,
      select: false,
    },
    emailVerificationExpires: {
      type: Date,
      default: null,
      select: false,
    },
    passwordResetToken: {
      type: String,
      default: null,
      select: false,
    },
    passwordResetExpires: {
      type: Date,
      default: null,
      select: false,
    },
    isPrivate: {
      type: Boolean,
      default: false,
    },
    pinnedPost: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
      default: null,
    },
    followers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    following: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    followRequests: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    blockedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    dismissedSuggestions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    savedPosts: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Post' }],
    lastSeen: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

userSchema.index({ name: 'text', username: 'text', bio: 'text' });

userSchema.pre('save', async function (next) {
  if (!this.isModified('password') || !this.password) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.password) return false;
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.toSafeObject = function () {
  return {
    _id: this._id,
    name: this.name,
    username: this.username,
    email: this.email,
    phone: this.phone || '',
    phoneVerified: Boolean(this.phoneVerified),
    avatar: this.avatar,
    coverImage: this.coverImage,
    bio: this.bio,
    location: this.location,
    website: this.website,
    verified: this.verified,
    emailVerified: Boolean(this.emailVerified),
    isPrivate: Boolean(this.isPrivate),
    pinnedPost: this.pinnedPost,
    followers: this.followers,
    following: this.following,
    followRequests: this.followRequests || [],
    blockedUsers: this.blockedUsers || [],
    savedPosts: this.savedPosts,
    followersCount: this.followers.length,
    followingCount: this.following.length,
    pendingRequestsCount: (this.followRequests || []).length,
    lastSeen: this.lastSeen,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
