const { pool } = require('../db/pool');
const { asyncHandler } = require('../utils/async-handler');
const { badRequest, unauthorized } = require('../utils/http-error');
const { hashPassword, verifyPassword } = require('../utils/password');
const { createSessionToken, hashToken, hoursFromNow } = require('../utils/token');
const { toMysqlDateTime } = require('../utils/date');

function publicUser(row) {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    display_name: row.display_name,
    active: row.active,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

const register = asyncHandler(async (req, res) => {
  const { username, password, display_name } = req.body;

  if (!username || !password || !display_name) {
    throw badRequest('username, password, and display_name are required');
  }

  const role = process.env.ALLOW_ADMIN_REGISTER === 'true' && req.body.role === 'admin' ? 'admin' : 'employee';
  const { hash, salt } = hashPassword(password);

  const [result] = await pool.execute(
    `INSERT INTO users (username, password_hash, salt, role, display_name, active)
     VALUES (?, ?, ?, ?, ?, 1)`,
    [username, hash, salt, role, display_name]
  );

  const [rows] = await pool.execute(
    'SELECT id, username, role, display_name, active, created_at, updated_at FROM users WHERE id = ?',
    [result.insertId]
  );

  res.status(201).json({
    success: true,
    data: publicUser(rows[0])
  });
});

const login = asyncHandler(async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    throw badRequest('username and password are required');
  }

  const [rows] = await pool.execute('SELECT * FROM users WHERE username = ? AND active = 1 LIMIT 1', [username]);

  if (!rows.length || !verifyPassword(password, rows[0].password_hash, rows[0].salt)) {
    throw unauthorized('Invalid username or password');
  }

  const token = createSessionToken();
  const tokenHash = hashToken(token);
  const expiresAt = hoursFromNow();

  await pool.execute('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)', [
    tokenHash,
    rows[0].id,
    toMysqlDateTime(expiresAt)
  ]);

  res.json({
    success: true,
    token,
    token_type: 'Bearer',
    expires_at: toMysqlDateTime(expiresAt),
    user: publicUser(rows[0]),
    data: {
      token,
      token_type: 'Bearer',
      expires_at: toMysqlDateTime(expiresAt),
      user: publicUser(rows[0])
    }
  });
});

const logout = asyncHandler(async (req, res) => {
  await pool.execute('DELETE FROM sessions WHERE token_hash = ?', [req.session.token_hash]);

  res.json({
    success: true,
    message: 'Logged out'
  });
});

const me = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: req.user
  });
});

module.exports = { register, login, logout, me };
