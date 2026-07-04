require('dotenv').config({ quiet: true });

const { pool } = require('../db/pool');
const { hashPassword } = require('../utils/password');

async function main() {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD || 'admin12345';
  const displayName = process.env.ADMIN_DISPLAY_NAME || 'Administrator';
  const { hash, salt } = hashPassword(password);

  await pool.execute(
    `INSERT INTO users (username, password_hash, salt, role, display_name, active)
     VALUES (?, ?, ?, 'admin', ?, 1)
     ON DUPLICATE KEY UPDATE
       password_hash = VALUES(password_hash),
       salt = VALUES(salt),
       role = 'admin',
       display_name = VALUES(display_name),
       active = 1`,
    [username, hash, salt, displayName]
  );

  console.log(`Admin user ready: ${username}`);
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
