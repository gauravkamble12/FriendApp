const User = require('../models/User');

/**
 * Returns the set of user IDs that cannot interact with `currentUser`
 * (users blocked by currentUser OR users who have blocked currentUser).
 */
async function getBlockedUserIds(currentUser) {
  const myBlocked = (currentUser.blockedUsers || []).map((id) => id.toString());
  const blockedByOthers = await User.find({ blockedUsers: currentUser._id })
    .select('_id')
    .lean();
  const set = new Set([...myBlocked, ...blockedByOthers.map((u) => u._id.toString())]);
  return Array.from(set);
}

/**
 * Returns user IDs whose private accounts are NOT followed by `currentUser`
 * (excluding currentUser itself).
 */
async function getHiddenPrivateAuthorIds(currentUser) {
  const followingIds = (currentUser.following || []).map((id) => id.toString());
  const privateUsers = await User.find({
    isPrivate: true,
    _id: { $nin: [currentUser._id, ...followingIds] },
  })
    .select('_id')
    .lean();
  return privateUsers.map((u) => u._id.toString());
}

/**
 * Checks whether `currentUser` is authorized to read/interact with `post`.
 * Enforces: draft ownership, mutual block list, and private account following.
 */
async function canAccessPost(post, currentUser) {
  if (!post || !currentUser) return false;
  const authorId = (post.author?._id || post.author)?.toString();
  const currentId = currentUser._id.toString();

  // Owners can always access their own posts & drafts
  if (authorId === currentId) return true;

  // Drafts are strictly private to their author
  if (post.status === 'draft') return false;

  // Enforce mutual block list
  const blockedIds = await getBlockedUserIds(currentUser);
  if (blockedIds.includes(authorId)) return false;

  // Enforce private accounts
  const author = await User.findById(authorId).select('isPrivate followers').lean();
  if (!author) return false;
  if (author.isPrivate) {
    return (author.followers || []).some((id) => id.toString() === currentId);
  }

  return true;
}

module.exports = { getBlockedUserIds, getHiddenPrivateAuthorIds, canAccessPost };
