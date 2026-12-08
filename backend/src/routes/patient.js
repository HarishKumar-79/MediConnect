const express = require('express');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { badRequest, parseId, sanitizeString } = require('../utils/controllerHelpers');
const { hashPassword, verifyPassword } = require('../utils/auth');
const {
  USER_SELECT,
  auditLog,
  findPatientForUser,
  isStrongPassword,
  notifyUser,
} = require('../utils/rbacHelpers');

const router = express.Router();
router.use(authenticate, authorize('Patient'));

async function requirePatient(req, res) {
  const patient = await findPatientForUser(req.user);
  if (!patient) {
    res.status(404).json({ error: 'Patient profile is not linked to this login email.' });
    return null;
  }
  return patient;
}

router.get('/dashboard', async (req, res, next) => {
  try {
    const patient = await requirePatient(req, res);
    const userEmail = req.user.email ? req.user.email.toLowerCase() : null;
    const userName = req.user.full_name ? req.user.full_name.trim() : null;
    const patientId = patient ? patient.id : 0;

    const [[upcoming], [previous], [reports], [bills], [feedback]] = await Promise.all([
      db.query("SELECT COUNT(*) AS total FROM appointments a LEFT JOIN patients p ON p.id = a.patient_id WHERE (a.patient_id = ? OR (LOWER(p.email) = LOWER(?) AND ? IS NOT NULL) OR (LOWER(p.name) = LOWER(?) AND ? IS NOT NULL) OR (LOWER(a.requester_name) = LOWER(?) AND ? IS NOT NULL)) AND a.status = 'Scheduled' AND a.appt_date >= CURDATE()", [patientId, userEmail, userEmail, userName, userName, userName, userName]),
      db.query("SELECT COUNT(*) AS total FROM appointments a LEFT JOIN patients p ON p.id = a.patient_id WHERE (a.patient_id = ? OR (LOWER(p.email) = LOWER(?) AND ? IS NOT NULL) OR (LOWER(p.name) = LOWER(?) AND ? IS NOT NULL) OR (LOWER(a.requester_name) = LOWER(?) AND ? IS NOT NULL)) AND a.status = 'Completed'", [patientId, userEmail, userEmail, userName, userName, userName, userName]),
      db.query("SELECT COUNT(*) AS total FROM medical_reports mr LEFT JOIN patients p ON p.id = mr.patient_id LEFT JOIN appointments a ON a.id = mr.appointment_id WHERE mr.patient_id = ? OR (LOWER(p.email) = LOWER(?) AND ? IS NOT NULL) OR (LOWER(p.name) = LOWER(?) AND ? IS NOT NULL) OR (LOWER(a.requester_name) = LOWER(?) AND ? IS NOT NULL)", [patientId, userEmail, userEmail, userName, userName, userName, userName]),
      db.query(
        `SELECT COUNT(*) AS total FROM billing b
         LEFT JOIN patients p ON b.patient_id = p.id
         LEFT JOIN appointments a ON b.appointment_id = a.id
         WHERE b.patient_id = ? OR (LOWER(p.email) = LOWER(?) AND ? IS NOT NULL) OR (LOWER(p.name) = LOWER(?) AND ? IS NOT NULL) OR (LOWER(a.requester_name) = LOWER(?) AND ? IS NOT NULL)`,
        [patientId, userEmail, userEmail, userName, userName, userName, userName]
      ),
      db.query('SELECT COUNT(*) AS total FROM feedback WHERE patient_id = ?', [patientId]),
    ]);
    res.json({
      patient: patient || { id: 0, name: req.user.full_name, email: req.user.email },
      cards: {
        upcomingAppointment: upcoming[0].total,
        previousAppointment: previous[0].total,
        medicalReports: reports[0].total,
        bills: bills[0].total,
        feedbackSubmitted: feedback[0].total,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get('/profile', async (req, res, next) => {
  try {
    const patient = await requirePatient(req, res);
    if (!patient) return;
    res.json({ account: req.user, patient });
  } catch (error) {
    next(error);
  }
});

router.put('/profile', async (req, res, next) => {
  try {
    const patient = await requirePatient(req, res);
    if (!patient) return;
    await db.query(
      `UPDATE patients SET name = ?, dob = ?, gender = ?, blood_group = ?, phone = ?, email = ?, address = ? WHERE id = ?`,
      [
        sanitizeString(req.body.name || req.body.full_name),
        sanitizeString(req.body.dob),
        sanitizeString(req.body.gender),
        sanitizeString(req.body.blood_group),
        sanitizeString(req.body.phone || req.body.mobile),
        req.user.email,
        sanitizeString(req.body.address),
        patient.id,
      ]
    );
    await db.query(
      `UPDATE rbac_users SET full_name = ?, mobile = ?, gender = ?, dob = ?, blood_group = ?,
       address = ?, emergency_contact = ?, profile_photo = COALESCE(?, profile_photo) WHERE id = ?`,
      [
        sanitizeString(req.body.name || req.body.full_name),
        sanitizeString(req.body.phone || req.body.mobile),
        sanitizeString(req.body.gender),
        sanitizeString(req.body.dob),
        sanitizeString(req.body.blood_group),
        sanitizeString(req.body.address),
        sanitizeString(req.body.emergency_contact),
        sanitizeString(req.body.profile_photo),
        req.user.id,
      ]
    );
    await auditLog(req.user.id, 'Patient profile updated', 'patients', patient.id, req);
    const [rows] = await db.query(`SELECT ${USER_SELECT} FROM rbac_users WHERE id = ?`, [req.user.id]);
    res.json(rows[0]);
  } catch (error) {
    next(error);
  }
});

router.put('/profile/password', async (req, res, next) => {
  try {
    if (!isStrongPassword(req.body.new_password)) {
      return badRequest(res, 'New password must be at least 8 characters with uppercase, lowercase, and a number.');
    }
    const [rows] = await db.query('SELECT password_hash FROM rbac_users WHERE id = ?', [req.user.id]);
    if (!(await verifyPassword(req.body.current_password, rows[0].password_hash))) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }
    await db.query('UPDATE rbac_users SET password_hash = ? WHERE id = ?', [await hashPassword(req.body.new_password), req.user.id]);
    await auditLog(req.user.id, 'Patient password changed', 'rbac_users', req.user.id, req);
    res.clearCookie('token');
    res.json({ message: 'Password changed. Please login again.' });
  } catch (error) {
    next(error);
  }
});

router.get('/doctors', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT d.id, d.doctor_code, d.name, d.specialization, d.department_id, dep.name AS department_name
       FROM doctors d LEFT JOIN departments dep ON dep.id = d.department_id
       WHERE d.status = 'active' ORDER BY d.name`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.post('/appointments', async (req, res, next) => {
  try {
    const patient = await requirePatient(req, res);
    if (!patient) return;
    const requesterName = sanitizeString(req.body.requester_name || req.body.name);
    const problem = sanitizeString(req.body.problem || req.body.reason);
    if (!requesterName || !problem) {
      return badRequest(res, 'Your name and problem description are required.');
    }
    const [result] = await db.query(
      `INSERT INTO appointments (patient_id, requester_name, doctor_id, appt_date, appt_time, reason, status, notes)
       VALUES (?, ?, NULL, NULL, NULL, ?, 'Requested', NULL)`,
      [patient.id, requesterName, problem]
    );
    await auditLog(req.user.id, 'Appointment requested', 'appointments', result.insertId, req);
    res.status(201).json({ id: result.insertId });
  } catch (error) {
    next(error);
  }
});

router.get('/appointments', async (req, res, next) => {
  try {
    const patient = await requirePatient(req, res);
    const userEmail = req.user.email ? req.user.email.toLowerCase() : null;
    const userName = req.user.full_name ? req.user.full_name.trim() : null;
    const patientId = patient ? patient.id : 0;

    const [rows] = await db.query(
      `SELECT a.*, d.name AS doctor_name, d.specialization FROM appointments a
       LEFT JOIN doctors d ON d.id = a.doctor_id
       LEFT JOIN patients p ON p.id = a.patient_id
       WHERE a.patient_id = ?
          OR (LOWER(p.email) = LOWER(?) AND ? IS NOT NULL)
          OR (LOWER(p.name) = LOWER(?) AND ? IS NOT NULL)
          OR (LOWER(a.requester_name) = LOWER(?) AND ? IS NOT NULL)
       ORDER BY a.appt_date DESC, a.appt_time DESC`,
      [patientId, userEmail, userEmail, userName, userName, userName, userName]
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.get('/prescriptions', async (req, res, next) => {
  try {
    const patient = await requirePatient(req, res);
    const userEmail = req.user.email ? req.user.email.toLowerCase() : null;
    const userName = req.user.full_name ? req.user.full_name.trim() : null;
    const patientId = patient ? patient.id : 0;

    const [rows] = await db.query(
      `SELECT pr.*, d.name AS doctor_name FROM prescriptions pr
       LEFT JOIN doctors d ON d.id = pr.doctor_id
       LEFT JOIN patients p ON p.id = pr.patient_id
       LEFT JOIN appointments a ON a.id = pr.appointment_id
       WHERE pr.patient_id = ?
          OR (LOWER(p.email) = LOWER(?) AND ? IS NOT NULL)
          OR (LOWER(p.name) = LOWER(?) AND ? IS NOT NULL)
          OR (LOWER(a.requester_name) = LOWER(?) AND ? IS NOT NULL)
       ORDER BY pr.created_at DESC`,
      [patientId, userEmail, userEmail, userName, userName, userName, userName]
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.get('/medical-reports', async (req, res, next) => {
  try {
    const patient = await requirePatient(req, res);
    const userEmail = req.user.email ? req.user.email.toLowerCase() : null;
    const userName = req.user.full_name ? req.user.full_name.trim() : null;
    const patientId = patient ? patient.id : 0;

    const [rows] = await db.query(
      `SELECT mr.*, d.name AS doctor_name FROM medical_reports mr
       LEFT JOIN doctors d ON d.id = mr.doctor_id
       LEFT JOIN patients p ON p.id = mr.patient_id
       LEFT JOIN appointments a ON a.id = mr.appointment_id
       WHERE mr.patient_id = ?
          OR (LOWER(p.email) = LOWER(?) AND ? IS NOT NULL)
          OR (LOWER(p.name) = LOWER(?) AND ? IS NOT NULL)
          OR (LOWER(a.requester_name) = LOWER(?) AND ? IS NOT NULL)
       ORDER BY mr.created_at DESC`,
      [patientId, userEmail, userEmail, userName, userName, userName, userName]
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.get('/bills', async (req, res, next) => {
  try {
    const patient = await requirePatient(req, res);
    const userEmail = req.user.email ? req.user.email.toLowerCase() : null;
    const userName = req.user.full_name ? req.user.full_name.trim() : null;
    const patientId = patient ? patient.id : 0;

    const [rows] = await db.query(
      `SELECT b.*, p.name AS patient_name, a.appt_date, a.appt_time, d.name AS doctor_name
       FROM billing b
       JOIN patients p ON b.patient_id = p.id
       LEFT JOIN appointments a ON b.appointment_id = a.id
       LEFT JOIN doctors d ON a.doctor_id = d.id
       WHERE b.patient_id = ?
          OR (LOWER(p.email) = LOWER(?) AND ? IS NOT NULL)
          OR (LOWER(p.name) = LOWER(?) AND ? IS NOT NULL)
       ORDER BY b.created_at DESC`,
      [patientId, userEmail, userEmail, userName, userName]
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

// Demo payment confirmation: a real deployment should replace this with a gateway callback.
router.put('/bills/:id/pay', async (req, res, next) => {
  const billId = parseId(req.params.id);
  if (!billId) return badRequest(res, 'A valid bill id is required.');
  try {
    const patient = await requirePatient(req, res);
    const userEmail = req.user.email ? req.user.email.toLowerCase() : null;
    const userName = req.user.full_name ? req.user.full_name.trim() : null;
    const patientId = patient ? patient.id : 0;

    const [rows] = await db.query(
      `SELECT b.id FROM billing b
       JOIN patients p ON b.patient_id = p.id
       WHERE b.id = ? AND b.status = 'Pending'
         AND (b.patient_id = ? OR (LOWER(p.email) = LOWER(?) AND ? IS NOT NULL) OR (LOWER(p.name) = LOWER(?) AND ? IS NOT NULL))`,
      [billId, patientId, userEmail, userEmail, userName, userName]
    );

    if (!rows.length) return res.status(404).json({ error: 'A pending bill was not found.' });

    await db.query(
      "UPDATE billing SET status = 'Paid', payment_date = CURDATE() WHERE id = ?",
      [billId]
    );
    await auditLog(req.user.id, 'Bill paid', 'billing', billId, req);
    res.json({ message: 'Payment recorded successfully.' });
  } catch (error) { next(error); }
});

router.post('/feedback', async (req, res, next) => {
  try {
    const patient = await requirePatient(req, res);
    if (!patient) return;
    const appointmentId = parseId(req.body.appointment_id);
    const doctorId = parseId(req.body.doctor_id);
    const rating = Number.parseInt(req.body.rating, 10);
    if (!appointmentId || !doctorId || rating < 1 || rating > 5) {
      return badRequest(res, 'appointment_id, doctor_id, and rating 1-5 are required.');
    }
    const [done] = await db.query(
      "SELECT id FROM appointments WHERE id = ? AND patient_id = ? AND doctor_id = ? AND status = 'Completed'",
      [appointmentId, patient.id, doctorId]
    );
    if (!done.length) {
      return res.status(403).json({ error: 'Feedback is allowed only after a completed appointment.' });
    }
    const [result] = await db.query(
      `INSERT INTO feedback
       (patient_id, doctor_id, appointment_id, rating, experience, hospital_cleanliness, staff_behaviour, waiting_time, suggestions, overall_comments, anonymous)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        patient.id,
        doctorId,
        appointmentId,
        rating,
        sanitizeString(req.body.experience),
        Number.parseInt(req.body.hospital_cleanliness || 0, 10) || null,
        Number.parseInt(req.body.staff_behaviour || 0, 10) || null,
        sanitizeString(req.body.waiting_time),
        sanitizeString(req.body.suggestions),
        sanitizeString(req.body.overall_comments),
        req.body.anonymous ? 1 : 0,
      ]
    );
    await auditLog(req.user.id, 'Feedback submitted', 'feedback', result.insertId, req);
    res.status(201).json({ id: result.insertId });
  } catch (error) {
    next(error);
  }
});

router.get('/feedback', async (req, res, next) => {
  try {
    const patient = await requirePatient(req, res);
    if (!patient) return;
    const [rows] = await db.query(
      `SELECT f.*, d.name AS doctor_name FROM feedback f
       JOIN doctors d ON d.id = f.doctor_id WHERE f.patient_id = ?
       ORDER BY f.updated_at DESC`,
      [patient.id]
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.put('/feedback/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'A valid feedback id is required.');
  try {
    const patient = await requirePatient(req, res);
    if (!patient) return;
    const [rows] = await db.query('SELECT status FROM feedback WHERE id = ? AND patient_id = ?', [id, patient.id]);
    if (!rows.length) return res.status(404).json({ error: 'Feedback not found.' });
    if (rows[0].status !== 'Submitted') return res.status(403).json({ error: 'Only unreviewed feedback can be edited.' });
    await db.query(
      `UPDATE feedback SET rating = ?, experience = ?, hospital_cleanliness = ?, staff_behaviour = ?,
       waiting_time = ?, suggestions = ?, overall_comments = ?, anonymous = ? WHERE id = ?`,
      [
        Number.parseInt(req.body.rating, 10),
        sanitizeString(req.body.experience),
        Number.parseInt(req.body.hospital_cleanliness || 0, 10) || null,
        Number.parseInt(req.body.staff_behaviour || 0, 10) || null,
        sanitizeString(req.body.waiting_time),
        sanitizeString(req.body.suggestions),
        sanitizeString(req.body.overall_comments),
        req.body.anonymous ? 1 : 0,
        id,
      ]
    );
    res.json({ message: 'Feedback updated.' });
  } catch (error) {
    next(error);
  }
});

router.get('/notifications', async (req, res, next) => {
  try {
    const [rows] = await db.query('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50', [req.user.id]);
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.get('/history', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      'SELECT id, action, entity_type, entity_id, created_at FROM audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 200',
      [req.user.id]
    );
    res.json(rows);
  } catch (error) { next(error); }
});

module.exports = router;
