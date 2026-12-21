
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

const getEnv = (key, fallback = '') => {
  const value = process.env[key];
  return typeof value === 'string' ? value.trim() : fallback;
};

const useSSL = getEnv('DB_SSL', 'false').toLowerCase() === 'true';

const pool = mysql.createPool({
  host: getEnv('DB_HOST', 'localhost'),
  user: getEnv('DB_USER', 'root'),
  password: getEnv('DB_PASSWORD', ''),
  database: getEnv('DB_NAME', 'hospital_db'),
  port: Number.parseInt(getEnv('DB_PORT', '3306'), 10),

  ssl: useSSL
    ? {
        minVersion: 'TLSv1.2',
        rejectUnauthorized: true
      }
    : undefined,

  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  decimalNumbers: true,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
});

async function testConnection() {
  try {
    const connection = await pool.getConnection();

    console.log('Database connected successfully.');
    console.log(`Host: ${getEnv('DB_HOST', 'localhost')}`);
    console.log(`Database: ${getEnv('DB_NAME', 'hospital_db')}`);
    console.log(`SSL Enabled: ${useSSL}`);

    connection.release();

  } catch (error) {
    console.error('Database connection failed.');
    console.error(`Reason: ${error.code || 'UNKNOWN'}`);
    console.error(`Message: ${error.message}`);
    console.error('Check database credentials and SSL configuration.');
  }
}

testConnection();

module.exports = pool;
