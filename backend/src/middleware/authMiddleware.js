const db = require('../config/db');
const { verifyToken } = require('../utils/auth');

async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  let token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    const path = req.originalUrl || req.url || '';
    if (path.includes('/admin')) token = req.cookies?.token_admin || req.cookies?.token;
    else if (path.includes('/doctor')) token = req.cookies?.token_doctor || req.cookies?.token;
    else if (path.includes('/patient')) token = req.cookies?.token_patient || req.cookies?.token;
    else if (path.includes('/staff')) token = req.cookies?.token_staff || req.cookies?.token;
    else token = req.cookies?.token;
  }

  if (!token) {
    return res.status(401).json({ error: 'Unauthorized. Login is required.' });
  }

  try {
    const decoded = verifyToken(token);
    const [rows] = await db.query(
      `SELECT id, user_code, role, full_name, email, mobile, gender, dob, blood_group, address,
              emergency_contact, profile_photo, last_login_at, created_at
       FROM rbac_users
       WHERE id = ?
       LIMIT 1`,
      [decoded.id]
    );

    if (!rows.length) {
      return res.status(401).json({ error: 'Unauthorized. Account no longer exists.' });
    }

    req.user = rows[0];
    return next();
  } catch (error) {
    return res.status(401).json({ error: 'Unauthorized. Token is invalid or expired.' });
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized. Login is required.' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden. You do not have permission for this role.' });
    }

    return next();
  };
}

module.exports = {
  authenticate,
  authorize,
};
