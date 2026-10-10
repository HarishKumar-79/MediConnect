const db = require('../config/db');
const { badRequest, handleDatabaseError, sanitizeString } = require('../utils/controllerHelpers');
const { hashPassword, signToken, verifyPassword } = require('../utils/auth');
const {
  USER_SELECT,
  auditLog,
  buildCode,
  findUserByRoleEmail,
  isStrongPassword,
  normalizeEmail,
  publicUser,
} = require('../utils/rbacHelpers');

function setAuthCookie(res, token, role) {
  const options = {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 8 * 60 * 60 * 1000,
  };
  res.cookie('token', token, options);
  if (role) {
    res.cookie(`token_${role.toLowerCase()}`, token, options);
  }
}

async function loginByRole(req, res, role) {
  const email = normalizeEmail(req.body.email);
  const password = sanitizeString(req.body.password);

  if (!email || !password) {
    return badRequest(res, 'email and password are required.');
  }

  try {
    const user = await findUserByRoleEmail(role, email);
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email, password, or role.' });
    }

    const token = signToken(user);
    await db.query('UPDATE rbac_users SET last_login_at = NOW() WHERE id = ?', [user.id]);
    await db.query(
      'INSERT INTO account_activity (user_id, action, ip_address, user_agent) VALUES (?, ?, ?, ?)',
      [user.id, `${role} login`, req.ip, req.headers['user-agent'] || null]
    );
    setAuthCookie(res, token, role);

    return res.json({ token, user: publicUser(user), redirectTo: `/${role.toLowerCase()}/dashboard` });
  } catch (error) {
    return handleDatabaseError(res, error);
  }
}

exports.adminLogin = (req, res) => loginByRole(req, res, 'Admin');
exports.doctorLogin = (req, res) => loginByRole(req, res, 'Doctor');
exports.patientLogin = (req, res) => loginByRole(req, res, 'Patient');

exports.patientRegister = async (req, res) => {
  const fullName = sanitizeString(req.body.full_name || req.body.name);
  const email = normalizeEmail(req.body.email);
  const password = sanitizeString(req.body.password);

  if (!fullName || !email || !password) {
    return badRequest(res, 'full_name, email, and password are required.');
  }

  if (!isStrongPassword(password)) {
    return badRequest(res, 'Password must be at least 8 characters with uppercase, lowercase, and a number.');
  }

  try {
    const passwordHash = await hashPassword(password);
    const [patientResult] = await db.query(
      `INSERT INTO patients (name, dob, gender, blood_group, phone, email, address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        fullName,
        sanitizeString(req.body.dob),
        sanitizeString(req.body.gender),
        sanitizeString(req.body.blood_group),
        sanitizeString(req.body.mobile || req.body.phone),
        email,
        sanitizeString(req.body.address),
      ]
    );

    const [userResult] = await db.query(
      `INSERT INTO rbac_users
        (user_code, role, full_name, email, password_hash, mobile, gender, dob, blood_group, address, emergency_contact)
       VALUES (?, 'Patient', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        null,
        fullName,
        email,
        passwordHash,
        sanitizeString(req.body.mobile || req.body.phone),
        sanitizeString(req.body.gender),
        sanitizeString(req.body.dob),
        sanitizeString(req.body.blood_group),
        sanitizeString(req.body.address),
        sanitizeString(req.body.emergency_contact),
      ]
    );

    await db.query('UPDATE rbac_users SET user_code = ? WHERE id = ?', [
      buildCode('PAT-U-', userResult.insertId),
      userResult.insertId,
    ]);

    const [rows] = await db.query(`SELECT ${USER_SELECT} FROM rbac_users WHERE id = ?`, [userResult.insertId]);
    await auditLog(userResult.insertId, 'Patient registered', 'patients', patientResult.insertId, req);

    const token = signToken(rows[0]);
    setAuthCookie(res, token, 'Patient');
    return res.status(201).json({ token, user: rows[0], redirectTo: '/patient/dashboard' });
  } catch (error) {
    return handleDatabaseError(res, error);
  }
};

exports.me = (req, res) => {
  return res.json({ user: req.user });
};

exports.logout = (req, res) => {
  res.clearCookie('token');
  res.clearCookie('token_admin');
  res.clearCookie('token_doctor');
  res.clearCookie('token_patient');
  return res.json({ message: 'Logged out securely.' });
};
