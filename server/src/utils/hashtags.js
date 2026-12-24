function extractHashtags(text = '') {
  const matches = text.match(/#[a-zA-Z0-9_]{2,30}/g) || [];
  return Array.from(new Set(matches.map((tag) => tag.slice(1).toLowerCase()))).slice(0, 10);
}

function extractMentions(text = '') {
  const matches = text.match(/@([a-zA-Z0-9_.-]{3,30})/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))).slice(0, 10);
}

module.exports = { extractHashtags, extractMentions };
