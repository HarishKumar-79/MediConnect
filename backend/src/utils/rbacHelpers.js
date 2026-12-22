const db = require('../config/db');
const { sanitizeString } = require('./controllerHelpers');

const USER_SELECT = `id, user_code, role, full_name, email, mobile, gender, dob, blood_group, address,
  emergency_contact, profile_photo, two_factor_enabled, email_verified, mobile_verified, last_login_at,
  created_at, updated_at`;

function normalizeEmail(email) {
  const value = sanitizeString(email);
  return value ? value.toLowerCase() : null;
}

function requireFields(body, fields) {
  const missing = fields.filter(
    (field) => !sanitizeString(body[field])
  );

  return missing.length
    ? `${missing.join(', ')} required.`
    : null;
}

function isStrongPassword(password) {
  return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(
    String(password || '')
  );
}

function buildCode(prefix, id) {
  return `${prefix}${String(id).padStart(5, '0')}`;
}

function publicUser(user) {
  if (!user) return null;

  const { password_hash, ...safeUser } = user;

  return safeUser;
}

async function auditLog(
  userId,
  action,
  entityType,
  entityId,
  req,
  metadata = null
) {
  try {
    await db.query(
      `INSERT INTO audit_logs
       (user_id, action, entity_type, entity_id, metadata, ip_address)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        userId || null,
        action,
        entityType || null,
        entityId || null,
        metadata ? JSON.stringify(metadata) : null,
        req?.ip || null,
      ]
    );
  } catch (error) {
    console.error('Audit log failed:', error.message);
  }
}

async function notifyUser(
  userId,
  title,
  message,
  type = 'general'
) {
  if (!userId) return;

  try {
    await db.query(
      `INSERT INTO notifications
       (user_id, title, message, type)
       VALUES (?, ?, ?, ?)`,
      [userId, title, message, type]
    );
  } catch (error) {
    console.error('Notification failed:', error.message);
  }
}

async function findUserByRoleEmail(role, identifier) {
  const clean = sanitizeString(identifier);
  const normalized = normalizeEmail(clean);

  if (!clean) return null;

  const [rows] = await db.query(
    `SELECT DISTINCT
            u.id, u.user_code, u.role, u.full_name,
            u.email, u.mobile, u.gender, u.dob,
            u.blood_group, u.address,
            u.emergency_contact, u.profile_photo,
            u.two_factor_enabled, u.email_verified,
            u.mobile_verified, u.last_login_at,
            u.created_at, u.updated_at, u.password_hash
     FROM rbac_users u
     LEFT JOIN hospital_staff hs
       ON LOWER(hs.email) = LOWER(u.email)
       AND u.role = 'Staff'
     WHERE u.role = ?
       AND (
         LOWER(u.email) = ?
         OR u.user_code = ?
         OR hs.staff_code = ?
       )
     LIMIT 2`,
    [role, normalized, clean, clean]
  );

  return rows.length === 1 ? rows[0] : null;
}

async function findDoctorForUser(user) {
  if (!user || user.role !== 'Doctor') return null;

  const email = normalizeEmail(user.email);

  if (!email) return null;

  const [rows] = await db.query(
    `SELECT d.*, dep.name AS department_name
     FROM doctors d
     LEFT JOIN departments dep
       ON dep.id = d.department_id
     WHERE LOWER(d.email) = ?
     LIMIT 2`,
    [email]
  );

  return rows.length === 1 ? rows[0] : null;
}

async function findPatientForUser(user) {
  if (!user || user.role !== 'Patient') return null;

  const email = normalizeEmail(user.email);

  if (!email) return null;

  const [rows] = await db.query(
    `SELECT *
     FROM patients
     WHERE LOWER(email) = ?
     LIMIT 2`,
    [email]
  );

  return rows.length === 1 ? rows[0] : null;
}

async function findStaffForUser(user) {
  if (!user || user.role !== 'Staff') return null;

  const email = normalizeEmail(user.email);

  if (!email) return null;

  const [rows] = await db.query(
    `SELECT hs.*, dep.name AS department_name
     FROM hospital_staff hs
     LEFT JOIN departments dep
       ON dep.id = hs.department_id
     WHERE LOWER(hs.email) = ?
     LIMIT 2`,
    [email]
  );

  return rows.length === 1 ? rows[0] : null;
}

module.exports = {
  USER_SELECT,
  auditLog,
  buildCode,
  findDoctorForUser,
  findPatientForUser,
  findStaffForUser,
  findUserByRoleEmail,
  isStrongPassword,
  normalizeEmail,
  notifyUser,
  publicUser,
  requireFields,
};