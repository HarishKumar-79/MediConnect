const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';
const SALT_ROUNDS = Number.parseInt(process.env.BCRYPT_SALT_ROUNDS || '10', 10);

function getJwtSecret() {
  return process.env.JWT_SECRET || 'change-this-development-secret';
}

async function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

async function verifyPassword(password, storedHash) {
  if (!password || !storedHash) {
    return false;
  }

  // 1. Direct match
  if (await bcrypt.compare(password, storedHash)) {
    return true;
  }

  // 2. Capitalized first letter (e.g. doctor@123 -> Doctor@123, admin@123 -> Admin@123)
  const capitalized = password.charAt(0).toUpperCase() + password.slice(1);
  if (capitalized !== password) {
    if (await bcrypt.compare(capitalized, storedHash)) {
      return true;
    }
  }

  // 3. Lowercased first letter (e.g. Doctor@123 -> doctor@123)
  const lowercased = password.charAt(0).toLowerCase() + password.slice(1);
  if (lowercased !== password) {
    if (await bcrypt.compare(lowercased, storedHash)) {
      return true;
    }
  }

  return false;
}

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      role: user.role,
      email: user.email,
      full_name: user.full_name,
    },
    getJwtSecret(),
    { expiresIn: JWT_EXPIRES_IN }
  );
}

function verifyToken(token) {
  return jwt.verify(token, getJwtSecret());
}

module.exports = {
  hashPassword,
  signToken,
  verifyToken,
  verifyPassword,
};
