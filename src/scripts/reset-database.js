require('dotenv').config({ quiet: true });

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function main() {
  const schemaPath = path.resolve(__dirname, '..', '..', 'mariadb-schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  const databaseUrl =
    process.env.DATABASE_URL ||
    process.env.MYSQL_URL ||
    process.env.MYSQL_PUBLIC_URL ||
    process.env.MARIADB_URL;

  const connection = databaseUrl
    ? await mysql.createConnection({ uri: databaseUrl, multipleStatements: true })
    : process.env.MYSQLHOST
      ? await mysql.createConnection({
          host: process.env.MYSQLHOST,
          port: Number(process.env.MYSQLPORT || 3306),
          user: process.env.MYSQLUSER || 'root',
          password: process.env.MYSQLPASSWORD || '',
          multipleStatements: true
        })
    : await mysql.createConnection({
        host: process.env.DB_HOST || '127.0.0.1',
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        multipleStatements: true
      });

  try {
    await connection.query(sql);
    console.log('Database reset complete.');
  } finally {
    await connection.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
