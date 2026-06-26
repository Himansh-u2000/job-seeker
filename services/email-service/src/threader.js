// Email threading utilities

function extractReferences(headers = {}) {
  const refStr = headers['references'] || '';
  return refStr.split(/\s+/).filter(Boolean);
}

function extractInReplyTo(headers = {}) {
  return headers['in-reply-to'] || '';
}

function generateMessageId(domain = 'jobseeker.local') {
  return `<${Date.now()}.${Math.random().toString(36).slice(2)}@${domain}>`;
}

module.exports = { extractReferences, extractInReplyTo, generateMessageId };
