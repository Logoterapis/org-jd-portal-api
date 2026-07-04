const mysql = require('mysql2/promise');

const databaseUrl =
  process.env.DATABASE_URL ||
  process.env.MYSQL_URL ||
  process.env.MYSQL_PUBLIC_URL ||
  process.env.MARIADB_URL;

const sharedOptions = {
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  supportBigNumbers: true,
  bigNumberStrings: true,
  dateStrings: true,
  multipleStatements: false
};

const pool = databaseUrl
  ? mysql.createPool({ uri: databaseUrl, ...sharedOptions })
  : process.env.MYSQLHOST
    ? mysql.createPool({
        host: process.env.MYSQLHOST,
        port: Number(process.env.MYSQLPORT || 3306),
        user: process.env.MYSQLUSER || 'root',
        password: process.env.MYSQLPASSWORD || '',
        database: process.env.MYSQLDATABASE || 'railway',
        ...sharedOptions
      })
  : mysql.createPool({
      host: process.env.DB_HOST || '127.0.0.1',
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'org_jd_portal',
      ...sharedOptions
    });

async function pingDatabase() {
  const [rows] = await pool.query('SELECT 1 AS ok');
  return rows[0];
}

module.exports = { pool, pingDatabase };
