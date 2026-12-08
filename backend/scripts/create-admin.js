const path = require('path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const { hashPassword } = require('../src/utils/auth');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

function readArg(name) {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length).trim() : null;
}

function requireArg(name) {
  const value = readArg(name);
  if (!value) {
    throw new Error(`Missing --${name}=value`);
  }
  return value;
}

function isStrongPassword(password) {
  return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(password);
}

async function main() {
  const fullName = requireArg('name');
  const email = requireArg('email').toLowerCase();
  const password = requireArg('password');
  const mobile = readArg('mobile');

  if (!isStrongPassword(password)) {
    throw new Error('Password must be at least 8 characters with uppercase, lowercase, and a number.');
  }

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'hospital_db',
    port: Number.parseInt(process.env.DB_PORT || '3306', 10),
  });

  try {
    const [existing] = await connection.query(
      "SELECT id FROM rbac_users WHERE role = 'Admin' AND email = ? LIMIT 1",
      [email]
    );

    if (existing.length) {
      await connection.query(
        `UPDATE rbac_users
         SET full_name = ?, password_hash = ?, mobile = COALESCE(?, mobile), email_verified = 1
         WHERE id = ?`,
        [fullName, await hashPassword(password), mobile, existing[0].id]
      );
      console.log(`Admin account updated successfully: ${email} (ID: ${existing[0].id})`);
      return;
    }

    const [result] = await connection.query(
      `INSERT INTO rbac_users (user_code, role, full_name, email, password_hash, mobile, email_verified)
       VALUES (?, 'Admin', ?, ?, ?, ?, 1)`,
      [null, fullName, email, await hashPassword(password), mobile]
    );

    const code = `ADM-U-${String(result.insertId).padStart(5, '0')}`;
    await connection.query('UPDATE rbac_users SET user_code = ? WHERE id = ?', [code, result.insertId]);
    console.log(`Admin created successfully: ${email} (${code})`);
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(`Failed to create admin: ${error.message}`);
  process.exitCode = 1;
});
