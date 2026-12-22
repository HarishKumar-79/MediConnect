const db = require('../config/db');

const {
  badRequest,
  handleDatabaseError,
  sanitizeString,
  isValidDate,
} = require('../utils/controllerHelpers');

const {
  hashPassword,
  signToken,
  verifyPassword,
} = require('../utils/auth');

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
  const rawInput = sanitizeString(
    req.body.email ||
    req.body.identifier ||
    req.body.employee_id
  );

  const email = normalizeEmail(rawInput);
  const password = req.body.password;

  if (!rawInput || typeof password !== 'string' || !password) {
    return badRequest(
      res,
      'Email/Employee ID and password are required.'
    );
  }

  try {
    let user;

    if (role) {
      user = await findUserByRoleEmail(role, rawInput);
    } else {
      const [rows] = await db.query(
        `SELECT u.id, u.user_code, u.role, u.full_name,
                u.email, u.mobile, u.gender, u.dob,
                u.blood_group, u.address,
                u.emergency_contact, u.profile_photo,
                u.two_factor_enabled, u.email_verified,
                u.mobile_verified, u.last_login_at,
                u.created_at, u.updated_at, u.password_hash
         FROM rbac_users u
         WHERE LOWER(u.email) = ?
            OR u.user_code = ?
            OR (
              u.role = 'Staff'
              AND EXISTS (
                SELECT 1
                FROM hospital_staff hs
                WHERE LOWER(hs.email) = LOWER(u.email)
                AND hs.staff_code = ?
              )
            )
         LIMIT 2`,
        [email, rawInput, rawInput]
      );

      user = rows.length === 1 ? rows[0] : null;
    }

    if (
      !user ||
      (role && user.role !== role) ||
      !(await verifyPassword(password, user.password_hash))
    ) {
      return res.status(401).json({
        error: 'Invalid email, Employee ID or password.',
      });
    }

    const actualRole = user.role;
    const token = signToken(user);

    await db.query(
      'UPDATE rbac_users SET last_login_at = NOW() WHERE id = ?',
      [user.id]
    );

    await db.query(
      `INSERT INTO account_activity
       (user_id, action, ip_address, user_agent)
       VALUES (?, ?, ?, ?)`,
      [
        user.id,
        `${actualRole} login`,
        req.ip,
        req.headers['user-agent'] || null,
      ]
    );

    setAuthCookie(res, token, actualRole);

    return res.json({
      token,
      user: publicUser(user),
      redirectTo: `/${actualRole.toLowerCase()}/dashboard`,
    });

  } catch (error) {
    return handleDatabaseError(res, error);
  }
}

exports.login = (req, res) =>
  loginByRole(req, res, null);

exports.adminLogin = (req, res) =>
  loginByRole(req, res, 'Admin');

exports.doctorLogin = (req, res) =>
  loginByRole(req, res, 'Doctor');

exports.patientLogin = (req, res) =>
  loginByRole(req, res, 'Patient');

exports.staffLogin = (req, res) =>
  loginByRole(req, res, 'Staff');


exports.patientRegister = async (req, res) => {
  const fullName = sanitizeString(
    req.body.full_name || req.body.name
  );

  const email = normalizeEmail(req.body.email);
  const password = req.body.password;

  const dob = sanitizeString(req.body.dob) || null;
  const gender = sanitizeString(req.body.gender) || null;
  const bloodGroup = sanitizeString(req.body.blood_group) || null;

  const mobile = sanitizeString(
    req.body.mobile || req.body.phone
  ) || null;

  const address = sanitizeString(req.body.address) || null;

  const emergencyContact =
    sanitizeString(req.body.emergency_contact) || null;

  if (
    !fullName ||
    !email ||
    typeof password !== 'string' ||
    !password
  ) {
    return badRequest(
      res,
      'Full name, email and password are required.'
    );
  }

  if (fullName.length > 120) {
    return badRequest(res, 'Full name is too long.');
  }

  if (
    email.length > 150 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return badRequest(res, 'Enter a valid email address.');
  }

  if (
    !isStrongPassword(password) ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    return badRequest(
      res,
      'Password must contain at least 8 characters, uppercase, lowercase and a number, and must not exceed 72 bytes.'
    );
  }

  if (
    dob &&
    (
      !isValidDate(dob) ||
      dob > new Date().toISOString().slice(0, 10)
    )
  ) {
    return badRequest(res, 'Invalid date of birth.');
  }

  if (
    gender &&
    !['Male', 'Female', 'Other'].includes(gender)
  ) {
    return badRequest(res, 'Invalid gender.');
  }

  if (
    bloodGroup &&
    ![
      'A+', 'A-', 'B+', 'B-',
      'AB+', 'AB-', 'O+', 'O-'
    ].includes(bloodGroup)
  ) {
    return badRequest(res, 'Invalid blood group.');
  }

  let connection;
  let committed = false;

  try {
    const passwordHash = await hashPassword(password);

    connection = await db.getConnection();

    await connection.beginTransaction();

    // Check whether the account already exists.
    const [existingUsers] = await connection.query(
      'SELECT id FROM rbac_users WHERE email = ?',
      [email]
    );

    // Check whether a patient record already exists.
    const [existingPatients] = await connection.query(
      'SELECT id FROM patients WHERE email = ?',
      [email]
    );

    if (existingUsers.length || existingPatients.length) {
      await connection.rollback();

      return res.status(409).json({
        error:
          'Registration cannot be completed with this email. Please log in or contact the hospital.',
      });
    }

    // Create patient record.
    const [patientResult] = await connection.query(
      `INSERT INTO patients
       (name, dob, gender, blood_group, phone, email, address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        fullName,
        dob,
        gender,
        bloodGroup,
        mobile,
        email,
        address,
      ]
    );

    // Create patient login account.
    const [userResult] = await connection.query(
      `INSERT INTO rbac_users
       (
         user_code, role, full_name, email,
         password_hash, mobile, gender, dob,
         blood_group, address, emergency_contact
       )
       VALUES (?, 'Patient', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        null,
        fullName,
        email,
        passwordHash,
        mobile,
        gender,
        dob,
        bloodGroup,
        address,
        emergencyContact,
      ]
    );

    await connection.query(
      'UPDATE rbac_users SET user_code = ? WHERE id = ?',
      [
        buildCode('PAT-U-', userResult.insertId),
        userResult.insertId,
      ]
    );

    const [rows] = await connection.query(
      `SELECT ${USER_SELECT}
       FROM rbac_users
       WHERE id = ?`,
      [userResult.insertId]
    );

    const token = signToken(rows[0]);

    // Save both records together.
    await connection.commit();
    committed = true;

    connection.release();
    connection = null;

    try {
      await auditLog(
        userResult.insertId,
        'Patient registered',
        'patients',
        patientResult.insertId,
        req
      );
    } catch (auditError) {
      console.error('Registration audit failed:', auditError.message);
    }

    setAuthCookie(res, token, 'Patient');

    return res.status(201).json({
      token,
      user: rows[0],
      redirectTo: '/patient/dashboard',
    });

  } catch (error) {
    if (connection && !committed) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error('Rollback failed:', rollbackError.message);
      }
    }

    if (error.code === 'ER_DUP_ENTRY' || error.errno === 1062) {
      return res.status(409).json({
        error:
          'Registration cannot be completed with this email. Please log in or contact the hospital.',
      });
    }

    return handleDatabaseError(res, error);

  } finally {
    if (connection) {
      connection.release();
    }
  }
};


exports.me = (req, res) => {
  return res.json({
    user: req.user,
  });
};


exports.logout = (req, res) => {
  res.clearCookie('token');
  res.clearCookie('token_admin');
  res.clearCookie('token_doctor');
  res.clearCookie('token_patient');
  res.clearCookie('token_staff');

  return res.json({
    message: 'Logged out securely.',
  });
};