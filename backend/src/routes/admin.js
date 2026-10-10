const express = require('express');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { badRequest, parseId, sanitizeString } = require('../utils/controllerHelpers');
const { hashPassword, verifyPassword } = require('../utils/auth');
const {
  USER_SELECT,
  auditLog,
  buildCode,
  isStrongPassword,
  normalizeEmail,
  notifyUser,
} = require('../utils/rbacHelpers');

const router = express.Router();
router.use(authenticate, authorize('Admin'));

async function scalar(sql, params = []) {
  const [rows] = await db.query(sql, params);
  return Number(Object.values(rows[0] || { count: 0 })[0] || 0);
}

router.get('/dashboard', async (req, res, next) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const [monthlyRevenueRows] = await db.query(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM billing
       WHERE status = 'Paid' AND DATE_FORMAT(payment_date, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')`
    );
    res.json({
      cards: {
        totalDoctors: await scalar('SELECT COUNT(*) AS count FROM doctors'),
        totalPatients: await scalar('SELECT COUNT(*) AS count FROM patients'),
        todaysAppointments: await scalar('SELECT COUNT(*) AS count FROM appointments WHERE appt_date = ?', [today]),
        pendingComplaints: await scalar("SELECT COUNT(*) AS count FROM complaints WHERE status IN ('Pending','Under Review','Assigned','In Progress')"),
        resolvedComplaints: await scalar("SELECT COUNT(*) AS count FROM complaints WHERE status = 'Resolved'"),
        averageRating: await scalar('SELECT COALESCE(ROUND(AVG(rating), 1), 0) AS avg_rating FROM feedback'),
        monthlyRevenue: Number(monthlyRevenueRows[0].total || 0),
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get('/reports/summary', async (req, res, next) => {
  try {
    const [appointments] = await db.query(
      `SELECT status, COUNT(*) AS total FROM appointments GROUP BY status ORDER BY status`
    );
    const [departments] = await db.query(
      `SELECT dep.name, COUNT(d.id) AS doctors
       FROM departments dep LEFT JOIN doctors d ON d.department_id = dep.id
       GROUP BY dep.id, dep.name ORDER BY dep.name`
    );
    res.json({ appointments, departments, generatedAt: new Date().toISOString() });
  } catch (error) {
    next(error);
  }
});

router.get('/profile', (req, res) => res.json(req.user));

router.put('/profile', async (req, res, next) => {
  try {
    await db.query(
      `UPDATE rbac_users
       SET full_name = ?, mobile = ?, gender = ?, dob = ?, blood_group = ?, address = ?, emergency_contact = ?
       WHERE id = ?`,
      [
        sanitizeString(req.body.full_name),
        sanitizeString(req.body.mobile),
        sanitizeString(req.body.gender),
        sanitizeString(req.body.dob),
        sanitizeString(req.body.blood_group),
        sanitizeString(req.body.address),
        sanitizeString(req.body.emergency_contact),
        req.user.id,
      ]
    );
    await auditLog(req.user.id, 'Admin profile updated', 'rbac_users', req.user.id, req);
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
    await db.query('UPDATE rbac_users SET password_hash = ? WHERE id = ?', [
      await hashPassword(req.body.new_password),
      req.user.id,
    ]);
    await auditLog(req.user.id, 'Admin password changed', 'rbac_users', req.user.id, req);
    res.clearCookie('token');
    return res.json({ message: 'Password changed. Please login again.' });
  } catch (error) {
    next(error);
  }
});

router.get('/doctors', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT d.*, dep.name AS department_name, s.basic_pay, s.bonus, s.allowances, s.deductions, s.net_salary
       FROM doctors d
       LEFT JOIN departments dep ON dep.id = d.department_id
       LEFT JOIN salaries s ON s.doctor_id = d.id
       ORDER BY d.id DESC`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.post('/doctors', async (req, res, next) => {
  const name = sanitizeString(req.body.name);
  const email = normalizeEmail(req.body.email);
  const password = sanitizeString(req.body.password);
  if (!name || !email || !password || !sanitizeString(req.body.specialization)) {
    return badRequest(res, 'name, email, specialization, and password are required.');
  }
  if (!isStrongPassword(password)) {
    return badRequest(res, 'Password must be at least 8 characters with uppercase, lowercase, and a number.');
  }
  try {
    const [doctorResult] = await db.query(
      `INSERT INTO doctors (doctor_code, name, specialization, department_id, phone, email, experience, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        null,
        name,
        sanitizeString(req.body.specialization),
        parseId(req.body.department_id),
        sanitizeString(req.body.phone),
        email,
        Number.parseInt(req.body.experience || 0, 10),
        sanitizeString(req.body.status) || 'active',
      ]
    );
    await db.query('UPDATE doctors SET doctor_code = ? WHERE id = ?', [buildCode('DOC-', doctorResult.insertId), doctorResult.insertId]);
    const [userResult] = await db.query(
      `INSERT INTO rbac_users (user_code, role, full_name, email, password_hash, mobile, gender, dob, blood_group, address, emergency_contact)
       VALUES (?, 'Doctor', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        null,
        name,
        email,
        await hashPassword(password),
        sanitizeString(req.body.phone),
        sanitizeString(req.body.gender),
        sanitizeString(req.body.dob),
        sanitizeString(req.body.blood_group),
        sanitizeString(req.body.address),
        sanitizeString(req.body.emergency_contact),
      ]
    );
    await db.query('UPDATE rbac_users SET user_code = ? WHERE id = ?', [buildCode('DOC-U-', userResult.insertId), userResult.insertId]);
    await db.query('INSERT IGNORE INTO salaries (doctor_id, basic_pay, bonus, allowances, deductions, updated_by) VALUES (?, 0, 0, 0, 0, ?)', [doctorResult.insertId, req.user.id]);
    await auditLog(req.user.id, 'Doctor created', 'doctors', doctorResult.insertId, req);
    res.status(201).json({ id: doctorResult.insertId, doctor_code: buildCode('DOC-', doctorResult.insertId), name, email });
  } catch (error) {
    next(error);
  }
});

router.put('/doctors/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'A valid doctor id is required.');
  try {
    const [result] = await db.query(
      `UPDATE doctors SET name = ?, specialization = ?, department_id = ?, phone = ?, email = ?, experience = ?, status = ?
       WHERE id = ?`,
      [
        sanitizeString(req.body.name),
        sanitizeString(req.body.specialization),
        parseId(req.body.department_id),
        sanitizeString(req.body.phone),
        normalizeEmail(req.body.email),
        Number.parseInt(req.body.experience || 0, 10),
        sanitizeString(req.body.status) || 'active',
        id,
      ]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Doctor not found.' });
    await auditLog(req.user.id, 'Doctor updated', 'doctors', id, req);
    res.json({ message: 'Doctor updated.' });
  } catch (error) {
    next(error);
  }
});

router.delete('/doctors/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'A valid doctor id is required.');
  try {
    const [doctorRows] = await db.query('SELECT email FROM doctors WHERE id = ?', [id]);
    const [result] = await db.query('DELETE FROM doctors WHERE id = ?', [id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Doctor not found.' });
    if (doctorRows[0]?.email) {
      await db.query("DELETE FROM rbac_users WHERE role = 'Doctor' AND email = ?", [doctorRows[0].email]);
    }
    await auditLog(req.user.id, 'Doctor deleted', 'doctors', id, req);
    res.json({ message: 'Doctor deleted.' });
  } catch (error) {
    next(error);
  }
});

router.get('/patients', async (req, res, next) => {
  try {
    const [rows] = await db.query('SELECT * FROM patients ORDER BY id DESC');
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.get('/appointments', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT a.*, COALESCE(p.name, a.requester_name, 'Patient') AS patient_name, d.name AS doctor_name
       FROM appointments a
       LEFT JOIN patients p ON p.id = a.patient_id
       LEFT JOIN doctors d ON d.id = a.doctor_id
       ORDER BY a.appt_date DESC, a.appt_time DESC`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.get('/users', async (req, res, next) => {
  try {
    const [rows] = await db.query("SELECT id, user_code, full_name, email, mobile, created_at FROM rbac_users WHERE role = 'Patient' ORDER BY id DESC");
    res.json(rows);
  } catch (error) { next(error); }
});

router.put('/appointment-requests/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  const doctorId = parseId(req.body.doctor_id);
  const date = sanitizeString(req.body.appt_date);
  const time = sanitizeString(req.body.appt_time);
  if (!id || !doctorId || !date || !time) return badRequest(res, 'doctor_id, appt_date, and appt_time are required.');
  try {
    const [apptRows] = await db.query('SELECT * FROM appointments WHERE id = ?', [id]);
    if (!apptRows.length) return res.status(404).json({ error: 'Pending appointment request not found.' });
    let patientId = apptRows[0].patient_id;
    if (!patientId && apptRows[0].requester_name) {
      const [patRows] = await db.query('SELECT id FROM patients WHERE name = ? OR email = ? LIMIT 1', [apptRows[0].requester_name, apptRows[0].requester_name]);
      if (patRows.length) {
        patientId = patRows[0].id;
      } else {
        const [newPat] = await db.query('INSERT INTO patients (name) VALUES (?)', [apptRows[0].requester_name]);
        patientId = newPat.insertId;
      }
    }
    const [result] = await db.query(
      "UPDATE appointments SET doctor_id = ?, appt_date = ?, appt_time = ?, patient_id = COALESCE(?, patient_id), status = 'Scheduled', notes = ? WHERE id = ? AND status = 'Requested'",
      [doctorId, date, time, patientId, sanitizeString(req.body.notes), id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Pending appointment request not found.' });
    const [doctorUsers] = await db.query("SELECT ru.id FROM doctors d JOIN rbac_users ru ON ru.email = d.email AND ru.role = 'Doctor' WHERE d.id = ?", [doctorId]);
    const [patientUsers] = await db.query("SELECT ru.id FROM appointments a LEFT JOIN patients p ON p.id = a.patient_id JOIN rbac_users ru ON ru.email = p.email AND ru.role = 'Patient' WHERE a.id = ?", [id]);
    await notifyUser(doctorUsers[0]?.id, 'Appointment assigned', `You have a new scheduled appointment #${id}.`, 'appointment');
    await notifyUser(patientUsers[0]?.id, 'Appointment scheduled', 'Admin assigned your doctor and time slot.', 'appointment');
    await auditLog(req.user.id, 'Appointment request assigned', 'appointments', id, req);
    res.json({ message: 'Doctor and time slot assigned.' });
  } catch (error) { next(error); }
});

router.get('/departments', async (req, res, next) => {
  try {
    const [rows] = await db.query('SELECT * FROM departments ORDER BY name');
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.get('/staff', async (req, res, next) => {
  try {
    const [rows] = await db.query('SELECT * FROM hospital_staff ORDER BY id DESC');
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.post('/staff', async (req, res, next) => {
  try {
    const [result] = await db.query(
      'INSERT INTO hospital_staff (staff_code, name, role, email, phone, status) VALUES (?, ?, ?, ?, ?, ?)',
      [null, sanitizeString(req.body.name), sanitizeString(req.body.role), normalizeEmail(req.body.email), sanitizeString(req.body.phone), sanitizeString(req.body.status) || 'Active']
    );
    await db.query('UPDATE hospital_staff SET staff_code = ? WHERE id = ?', [buildCode('STF-', result.insertId), result.insertId]);
    await auditLog(req.user.id, 'Staff created', 'hospital_staff', result.insertId, req);
    res.status(201).json({ id: result.insertId, staff_code: buildCode('STF-', result.insertId) });
  } catch (error) {
    next(error);
  }
});

router.get('/salaries', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT s.id, d.id AS doctor_id, d.name AS doctor_name, d.doctor_code,
       COALESCE(s.basic_pay, 0) AS basic_pay, COALESCE(s.bonus, 0) AS bonus,
       COALESCE(s.allowances, 0) AS allowances, COALESCE(s.deductions, 0) AS deductions,
       COALESCE(s.net_salary, 0) AS net_salary
       FROM doctors d LEFT JOIN salaries s ON s.doctor_id = d.id ORDER BY d.name`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.put('/salaries/:doctorId', async (req, res, next) => {
  const doctorId = parseId(req.params.doctorId);
  if (!doctorId) return badRequest(res, 'A valid doctor id is required.');
  const basic = Number(req.body.basic_pay || 0);
  const bonus = Number(req.body.bonus || 0);
  const allowances = Number(req.body.allowances || 0);
  const deductions = Number(req.body.deductions || 0);
  try {
    await db.query(
      `INSERT INTO salaries (doctor_id, basic_pay, bonus, allowances, deductions, status, updated_by)
       VALUES (?, ?, ?, ?, ?, 'Approved', ?)
       ON DUPLICATE KEY UPDATE basic_pay = VALUES(basic_pay), bonus = VALUES(bonus),
       allowances = VALUES(allowances), deductions = VALUES(deductions), status = 'Approved', updated_by = VALUES(updated_by)`,
      [doctorId, basic, bonus, allowances, deductions, req.user.id]
    );
    const [salaryRows] = await db.query('SELECT * FROM salaries WHERE doctor_id = ?', [doctorId]);
    const salary = salaryRows[0];
    await db.query(
      `INSERT INTO salary_history (salary_id, doctor_id, month_year, basic_pay, bonus, allowances, deductions, net_salary, approved_by)
       VALUES (?, ?, DATE_FORMAT(CURDATE(), '%Y-%m'), ?, ?, ?, ?, ?, ?)`,
      [salary.id, doctorId, basic, bonus, allowances, deductions, salary.net_salary, req.user.id]
    );
    const [doctorRows] = await db.query('SELECT email FROM doctors WHERE id = ?', [doctorId]);
    const [userRows] = await db.query("SELECT id FROM rbac_users WHERE role = 'Doctor' AND email = ?", [doctorRows[0]?.email]);
    await notifyUser(userRows[0]?.id, 'Salary updated', 'Your salary record was updated by Admin.', 'salary');
    await auditLog(req.user.id, 'Doctor salary updated', 'salaries', salary.id, req);
    res.json(salary);
  } catch (error) {
    next(error);
  }
});

router.get('/salary-history', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT sh.*, d.name AS doctor_name FROM salary_history sh
       JOIN doctors d ON d.id = sh.doctor_id ORDER BY sh.created_at DESC`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.get('/complaints', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT c.*, d.name AS doctor_name, hs.name AS assigned_staff_name
       FROM complaints c
       JOIN doctors d ON d.id = c.doctor_id
       LEFT JOIN hospital_staff hs ON hs.id = c.assigned_staff_id
       ORDER BY c.updated_at DESC`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.put('/complaints/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'A valid complaint id is required.');
  const status = sanitizeString(req.body.status);
  try {
    await db.query(
      `UPDATE complaints SET status = ?, assigned_staff_id = ?, admin_response = ?, resolution_notes = ? WHERE id = ?`,
      [status, parseId(req.body.assigned_staff_id), sanitizeString(req.body.admin_response), sanitizeString(req.body.resolution_notes), id]
    );
    await db.query('INSERT INTO complaint_status_history (complaint_id, status, note, changed_by) VALUES (?, ?, ?, ?)', [id, status, sanitizeString(req.body.resolution_notes), req.user.id]);
    const [rows] = await db.query(
      `SELECT ru.id FROM complaints c JOIN doctors d ON d.id = c.doctor_id
       JOIN rbac_users ru ON ru.email = d.email AND ru.role = 'Doctor' WHERE c.id = ?`,
      [id]
    );
    await notifyUser(rows[0]?.id, 'Complaint status changed', `Your complaint status is now ${status}.`, 'complaint');
    await auditLog(req.user.id, 'Complaint status updated', 'complaints', id, req);
    res.json({ message: 'Complaint updated.' });
  } catch (error) {
    next(error);
  }
});

router.post('/complaints/:id/replies', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'A valid complaint id is required.');
  try {
    await db.query('INSERT INTO complaint_replies (complaint_id, user_id, message) VALUES (?, ?, ?)', [id, req.user.id, sanitizeString(req.body.message)]);
    await auditLog(req.user.id, 'Complaint replied', 'complaints', id, req);
    res.status(201).json({ message: 'Reply added.' });
  } catch (error) {
    next(error);
  }
});

router.get('/feedback', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT f.*, p.name AS patient_name, d.name AS doctor_name, dep.name AS department_name
       FROM feedback f
       JOIN patients p ON p.id = f.patient_id
       JOIN doctors d ON d.id = f.doctor_id
       LEFT JOIN departments dep ON dep.id = d.department_id
       ORDER BY f.updated_at DESC`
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
    await db.query('UPDATE feedback SET status = ? WHERE id = ?', [sanitizeString(req.body.status), id]);
    if (sanitizeString(req.body.reply)) {
      await db.query('INSERT INTO feedback_replies (feedback_id, admin_user_id, message) VALUES (?, ?, ?)', [id, req.user.id, sanitizeString(req.body.reply)]);
    }
    await auditLog(req.user.id, 'Feedback managed', 'feedback', id, req);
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
