const { pool } = require('../db/pool');
const { asyncHandler } = require('../utils/async-handler');
const { forbidden, unauthorized } = require('../utils/http-error');
const { hashToken } = require('../utils/token');

const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    throw unauthorized('Missing Bearer token');
  }

  const tokenHash = hashToken(token);
  const [rows] = await pool.execute(
    `SELECT
       s.token_hash,
       s.expires_at,
       u.id,
       u.username,
       u.role,
       u.display_name,
       u.active
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?
       AND s.expires_at > NOW()
       AND u.active = 1
     LIMIT 1`,
    [tokenHash]
  );

  if (!rows.length) {
    throw unauthorized('Invalid or expired token');
  }

  req.session = {
    token_hash: rows[0].token_hash,
    expires_at: rows[0].expires_at
  };
  req.user = {
    id: rows[0].id,
    username: rows[0].username,
    role: rows[0].role,
    display_name: rows[0].display_name,
    active: rows[0].active
  };

  next();
});

function requireAdmin(req, _res, next) {
  if (!req.user || req.user.role !== 'admin') {
    throw forbidden('Admin role required');
  }
  next();
}

module.exports = { authenticate, requireAdmin };
