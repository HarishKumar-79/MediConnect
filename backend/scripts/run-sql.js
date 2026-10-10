const fs = require('fs/promises');
const path = require('path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

async function main() {
  const relativeFilePath = process.argv[2];

  if (!relativeFilePath) {
    throw new Error('Please provide a SQL file path relative to the backend folder.');
  }

  const backendRoot = path.resolve(__dirname, '..');
  const sqlFilePath = path.resolve(backendRoot, relativeFilePath);
  const sql = await fs.readFile(sqlFilePath, 'utf8');

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    port: Number.parseInt(process.env.DB_PORT || '3306', 10),
    multipleStatements: true,
  });

  try {
    await connection.query(sql);
    console.log(`Executed ${relativeFilePath} successfully.`);
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(`Failed to execute SQL file: ${error.message}`);
  process.exitCode = 1;
});
