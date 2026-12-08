const path = require('path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const { hashPassword } = require('../src/utils/auth');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

function argument(name) {
  const value = process.argv.find((item) => item.startsWith(`--${name}=`));
  return value ? value.slice(name.length + 3).trim() : '';
}

async function main() {
  const email = argument('email').toLowerCase();
  const password = argument('password');
  if (!email || !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(password)) {
    throw new Error('Use --email=doctor@email --password=Password123 (8+ characters, upper, lower, number).');
  }
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost', user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'hospital_db', port: Number(process.env.DB_PORT || 3306),
  });
  try {
    const [doctors] = await connection.query('SELECT id, name, phone FROM doctors WHERE email = ? AND status = \'active\' LIMIT 1', [email]);
    if (!doctors.length) throw new Error('No active doctor record exists with this email. Create the doctor record first.');
    const doctor = doctors[0];
    const [accounts] = await connection.query("SELECT id FROM rbac_users WHERE email = ? AND role = 'Doctor' LIMIT 1", [email]);
    if (accounts.length) {
      await connection.query(
        "UPDATE rbac_users SET password_hash = ?, full_name = ?, mobile = COALESCE(?, mobile) WHERE id = ?",
        [await hashPassword(password), doctor.name, doctor.phone || null, accounts[0].id]
      );
      console.log(`Doctor login updated successfully: ${email}`);
      return;
    }
    const [result] = await connection.query(
      "INSERT INTO rbac_users (user_code, role, full_name, email, password_hash, mobile, email_verified) VALUES (?, 'Doctor', ?, ?, ?, ?, 1)",
      [null, doctor.name, email, await hashPassword(password), doctor.phone || null]
    );
    await connection.query('UPDATE rbac_users SET user_code = ? WHERE id = ?', [`DOC-U-${String(result.insertId).padStart(5, '0')}`, result.insertId]);
    await connection.query('INSERT IGNORE INTO salaries (doctor_id) VALUES (?)', [doctor.id]);
    console.log(`Doctor login created: ${email}`);
  } finally { await connection.end(); }
}

main().catch((error) => { console.error(`Failed to create doctor login: ${error.message}`); process.exitCode = 1; });
