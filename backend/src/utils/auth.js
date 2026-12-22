const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      'JWT_SECRET must be configured with at least 32 characters.'
    );
  }

  return secret;
}

function getSaltRounds() {
  const rounds = Number(
    process.env.BCRYPT_SALT_ROUNDS || '12'
  );

  if (!Number.isInteger(rounds) || rounds < 10 || rounds > 15) {
    throw new Error('Invalid BCRYPT_SALT_ROUNDS configuration.');
  }

  return rounds;
}

async function hashPassword(password) {
  return bcrypt.hash(password, getSaltRounds());
}

async function verifyPassword(password, storedHash) {
  if (
    typeof password !== 'string' ||
    typeof storedHash !== 'string' ||
    !password ||
    !storedHash
  ) {
    return false;
  }

  return bcrypt.compare(password, storedHash);
}

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      role: user.role,
      email: user.email,
      full_name: user.full_name
    },
    getJwtSecret(),
    {
      algorithm: 'HS256',
      expiresIn: process.env.JWT_EXPIRES_IN || '8h'
    }
  );
}

function verifyToken(token) {
  return jwt.verify(token, getJwtSecret(), {
    algorithms: ['HS256']
  });
}

module.exports = {
  hashPassword,
  signToken,
  verifyToken,
  verifyPassword
};