const express = require('express');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { badRequest, parseId, sanitizeString } = require('../utils/controllerHelpers');
const { hashPassword, verifyPassword } = require('../utils/auth');
const {
  USER_SELECT,
  auditLog,
  buildCode,
  findDoctorForUser,
  isStrongPassword,
  notifyUser,
} = require('../utils/rbacHelpers');

const router = express.Router();
router.use(authenticate, authorize('Doctor'));

async function requireDoctor(req, res) {
  const doctor = await findDoctorForUser(req.user);
  if (!doctor) {
    res.status(404).json({ error: 'Doctor profile is not linked to this login email.' });
    return null;
  }
  return doctor;
}

router.get('/dashboard', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);
    if (!doctor) return;
    const today = new Date().toISOString().slice(0, 10);
    const [[todayRows], [pendingRows], [salaryRows], [pendingComplaints], [resolvedComplaints]] = await Promise.all([
      db.query('SELECT COUNT(*) AS total FROM appointments WHERE doctor_id = ? AND appt_date = ?', [doctor.id, today]),
      db.query("SELECT COUNT(*) AS total FROM appointments WHERE doctor_id = ? AND appt_date = ? AND status = 'Scheduled'", [doctor.id, today]),
      db.query('SELECT COALESCE(net_salary, 0) AS total FROM salaries WHERE doctor_id = ?', [doctor.id]),
      db.query("SELECT COUNT(*) AS total FROM complaints WHERE doctor_id = ? AND status <> 'Resolved'", [doctor.id]),
      db.query("SELECT COUNT(*) AS total FROM complaints WHERE doctor_id = ? AND status = 'Resolved'", [doctor.id]),
    ]);
    res.json({
      doctor,
      cards: {
        todaysPatients: todayRows[0].total,
        pendingAppointments: pendingRows[0].total,
        salary: salaryRows[0]?.total || 0,
        pendingComplaints: pendingComplaints[0].total,
        resolvedComplaints: resolvedComplaints[0].total,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get('/profile', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);
    if (!doctor) return;
    const [salaryRows] = await db.query('SELECT * FROM salaries WHERE doctor_id = ?', [doctor.id]);
    res.json({ account: req.user, doctor, salary: salaryRows[0] || null });
  } catch (error) {
    next(error);
  }
});

router.put('/profile', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);
    if (!doctor) return;
    await db.query(
      `UPDATE doctors SET name = ?, specialization = ?, phone = ?, email = ?, experience = ? WHERE id = ?`,
      [
        sanitizeString(req.body.name),
        sanitizeString(req.body.specialization),
        sanitizeString(req.body.phone),
        req.user.email,
        Number.parseInt(req.body.experience || doctor.experience || 0, 10),
        doctor.id,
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
    await auditLog(req.user.id, 'Doctor profile updated', 'doctors', doctor.id, req);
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
    await auditLog(req.user.id, 'Doctor password changed', 'rbac_users', req.user.id, req);
    res.clearCookie('token');
    res.json({ message: 'Password changed. Please login again.' });
  } catch (error) {
    next(error);
  }
});

router.get('/appointments/today', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);
    if (!doctor) return;
    const [rows] = await db.query(
      `SELECT a.*, COALESCE(p.name, a.requester_name, 'Patient') AS patient_name, p.gender, p.blood_group, p.phone
       FROM appointments a LEFT JOIN patients p ON p.id = a.patient_id
       WHERE a.doctor_id = ? AND a.appt_date = CURDATE()
       ORDER BY a.appt_time`,
      [doctor.id]
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.get('/appointments/history', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);
    if (!doctor) return;
    const [rows] = await db.query(
      `SELECT a.*, COALESCE(p.name, a.requester_name, 'Patient') AS patient_name, p.gender, p.blood_group, p.phone
       FROM appointments a LEFT JOIN patients p ON p.id = a.patient_id
       WHERE a.doctor_id = ?
       ORDER BY a.appt_date DESC, a.appt_time DESC`,
      [doctor.id]
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.put('/appointments/:id/complete', async (req, res, next) => {
  const appointmentId = parseId(req.params.id);
  if (!appointmentId) return badRequest(res, 'A valid appointment id is required.');
  try {
    const doctor = await requireDoctor(req, res);
    if (!doctor) return;
    const [result] = await db.query(
      "UPDATE appointments SET status = 'Completed' WHERE id = ? AND doctor_id = ? AND status = 'Scheduled'",
      [appointmentId, doctor.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'A scheduled appointment was not found.' });
    const [patientUsers] = await db.query(
      `SELECT ru.id FROM appointments a LEFT JOIN patients p ON p.id = a.patient_id
       JOIN rbac_users ru ON (ru.email = p.email OR ru.full_name = a.requester_name) AND ru.role = 'Patient' WHERE a.id = ?`,
      [appointmentId]
    );
    await notifyUser(patientUsers[0]?.id, 'Appointment completed', 'Your appointment was marked completed. You can now submit feedback.', 'appointment');
    await auditLog(req.user.id, 'Appointment completed', 'appointments', appointmentId, req);
    res.json({ message: 'Appointment marked completed.' });
  } catch (error) { next(error); }
});

router.get('/patients/:id', async (req, res, next) => {
  const patientId = parseId(req.params.id);
  if (!patientId) return badRequest(res, 'A valid patient id is required.');
  try {
    const doctor = await requireDoctor(req, res);
    if (!doctor) return;
    const [allowed] = await db.query('SELECT id FROM appointments WHERE doctor_id = ? AND patient_id = ? LIMIT 1', [doctor.id, patientId]);
    if (!allowed.length) return res.status(403).json({ error: 'Forbidden. This patient is not assigned to you.' });
    const [rows] = await db.query('SELECT * FROM patients WHERE id = ?', [patientId]);
    res.json(rows[0]);
  } catch (error) {
    next(error);
  }
});

router.post('/prescriptions', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);
    if (!doctor) return;
    const appointmentId = parseId(req.body.appointment_id);
    let patientId = parseId(req.body.patient_id);
    if (!appointmentId || !sanitizeString(req.body.medicines)) {
      return badRequest(res, 'appointment_id and medicines are required.');
    }
    const [allowed] = await db.query("SELECT id, patient_id FROM appointments WHERE id = ? AND doctor_id = ? AND status IN ('Scheduled', 'Completed')", [appointmentId, doctor.id]);
    if (!allowed.length) return res.status(403).json({ error: 'Forbidden. Appointment is not assigned to you.' });
    if (!patientId) {
      patientId = allowed[0].patient_id;
    }
    const [result] = await db.query(
      `INSERT INTO prescriptions (appointment_id, doctor_id, patient_id, diagnosis, medicines, instructions)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [appointmentId, doctor.id, patientId, sanitizeString(req.body.diagnosis), sanitizeString(req.body.medicines), sanitizeString(req.body.instructions)]
    );
    await auditLog(req.user.id, 'Prescription added', 'prescriptions', result.insertId, req);
    res.status(201).json({ id: result.insertId });
  } catch (error) {
    next(error);
  }
});

router.post('/medical-reports', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);
    if (!doctor) return;
    const patientId = parseId(req.body.patient_id);
    if (!patientId || !sanitizeString(req.body.title) || !sanitizeString(req.body.report_url)) {
      return badRequest(res, 'patient_id, title, and report_url are required.');
    }
    const [result] = await db.query(
      `INSERT INTO medical_reports (appointment_id, patient_id, doctor_id, title, report_url, report_type, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [parseId(req.body.appointment_id), patientId, doctor.id, sanitizeString(req.body.title), sanitizeString(req.body.report_url), sanitizeString(req.body.report_type), req.user.id]
    );
    await auditLog(req.user.id, 'Medical report uploaded', 'medical_reports', result.insertId, req);
    res.status(201).json({ id: result.insertId });
  } catch (error) {
    next(error);
  }
});

router.get('/salary', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);
    if (!doctor) return;
    const [salary] = await db.query('SELECT * FROM salaries WHERE doctor_id = ?', [doctor.id]);
    const [history] = await db.query('SELECT * FROM salary_history WHERE doctor_id = ? ORDER BY created_at DESC', [doctor.id]);
    res.json({ current: salary[0] || null, history });
  } catch (error) {
    next(error);
  }
});

router.get('/salary-slip', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);
    if (!doctor) return;
    const [rows] = await db.query('SELECT * FROM salaries WHERE doctor_id = ?', [doctor.id]);
    const salary = rows[0] || {};
    const html = `<html><body><h1>Salary Slip</h1><p>Doctor: ${doctor.name}</p><p>Net Salary: ${salary.net_salary || 0}</p></body></html>`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="salary-slip.pdf"');
    res.send(Buffer.from(html));
  } catch (error) {
    next(error);
  }
});

router.get('/complaints', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);
    if (!doctor) return;
    const [rows] = await db.query('SELECT * FROM complaints WHERE doctor_id = ? ORDER BY updated_at DESC', [doctor.id]);
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.post('/complaints', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);
    if (!doctor) return;
    if (!sanitizeString(req.body.title) || !sanitizeString(req.body.category) || !sanitizeString(req.body.description)) {
      return badRequest(res, 'title, category, and description are required.');
    }
    const [result] = await db.query(
      `INSERT INTO complaints (complaint_number, doctor_id, title, category, priority, description, attachment_url)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        null,
        doctor.id,
        sanitizeString(req.body.title),
        sanitizeString(req.body.category),
        sanitizeString(req.body.priority) || 'Medium',
        sanitizeString(req.body.description),
        sanitizeString(req.body.attachment_url),
      ]
    );
    await db.query('UPDATE complaints SET complaint_number = ? WHERE id = ?', [buildCode('CMP-', result.insertId), result.insertId]);
    await db.query('INSERT INTO complaint_status_history (complaint_id, status, note, changed_by) VALUES (?, ?, ?, ?)', [result.insertId, 'Pending', 'Submitted', req.user.id]);
    await auditLog(req.user.id, 'Complaint submitted', 'complaints', result.insertId, req);
    res.status(201).json({ id: result.insertId, complaint_number: buildCode('CMP-', result.insertId) });
  } catch (error) {
    next(error);
  }
});

router.put('/complaints/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'A valid complaint id is required.');
  try {
    const doctor = await requireDoctor(req, res);
    if (!doctor) return;
    const [rows] = await db.query('SELECT status FROM complaints WHERE id = ? AND doctor_id = ?', [id, doctor.id]);
    if (!rows.length) return res.status(404).json({ error: 'Complaint not found.' });
    if (rows[0].status !== 'Pending') return res.status(403).json({ error: 'Only Pending complaints can be edited.' });
    await db.query('UPDATE complaints SET title = ?, category = ?, priority = ?, description = ?, attachment_url = ? WHERE id = ?', [
      sanitizeString(req.body.title),
      sanitizeString(req.body.category),
      sanitizeString(req.body.priority),
      sanitizeString(req.body.description),
      sanitizeString(req.body.attachment_url),
      id,
    ]);
    res.json({ message: 'Complaint updated.' });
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
