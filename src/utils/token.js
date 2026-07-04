const crypto = require('crypto');

function createSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function hoursFromNow(hours) {
  const ttl = Number(hours || process.env.SESSION_TTL_HOURS || 24);
  return new Date(Date.now() + ttl * 60 * 60 * 1000);
}

module.exports = { createSessionToken, hashToken, hoursFromNow };
