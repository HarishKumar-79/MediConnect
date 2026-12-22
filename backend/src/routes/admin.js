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
  const notes = sanitizeString(req.body.notes);

  if (!id || !doctorId || !date || !time) {
    return badRequest(
      res,
      'doctor_id, appt_date, and appt_time are required.'
    );
  }

  try {
    // Find the pending appointment request.
    const [apptRows] = await db.query(
      `SELECT id, patient_id, status
       FROM appointments
       WHERE id = ? AND status = 'Requested'`,
      [id]
    );

    if (!apptRows.length) {
      return res.status(404).json({
        error: 'Pending appointment request not found.',
      });
    }

    const patientId = apptRows[0].patient_id;

    // Never create a patient using only their name.
    if (!patientId) {
      return res.status(409).json({
        error: 'Appointment is not linked to a valid patient.',
      });
    }

    // Verify that the patient exists.
    const [patients] = await db.query(
      'SELECT id FROM patients WHERE id = ?',
      [patientId]
    );

    if (!patients.length) {
      return res.status(404).json({
        error: 'Linked patient not found.',
      });
    }

    // Verify that the doctor exists.
    const [doctors] = await db.query(
      'SELECT id FROM doctors WHERE id = ?',
      [doctorId]
    );

    if (!doctors.length) {
      return res.status(404).json({
        error: 'Selected doctor not found.',
      });
    }

    // Schedule the appointment.
    const [result] = await db.query(
      `UPDATE appointments
       SET doctor_id = ?,
           appt_date = ?,
           appt_time = ?,
           status = 'Scheduled',
           notes = ?
       WHERE id = ?
       AND patient_id = ?
       AND status = 'Requested'`,
      [
        doctorId,
        date,
        time,
        notes,
        id,
        patientId,
      ]
    );

    if (!result.affectedRows) {
      return res.status(409).json({
        error: 'Appointment request has already changed.',
      });
    }

    // Send notifications and record activity.
    try {
      const [doctorUsers] = await db.query(
        `SELECT ru.id
         FROM doctors d
         JOIN rbac_users ru
           ON ru.email = d.email
           AND ru.role = 'Doctor'
         WHERE d.id = ?
         LIMIT 2`,
        [doctorId]
      );

      const [patientUsers] = await db.query(
        `SELECT ru.id
         FROM patients p
         JOIN rbac_users ru
           ON ru.email = p.email
           AND ru.role = 'Patient'
         WHERE p.id = ?
         LIMIT 2`,
        [patientId]
      );

      if (doctorUsers.length === 1) {
        await notifyUser(
          doctorUsers[0].id,
          'Appointment assigned',
          `You have a new scheduled appointment #${id}.`,
          'appointment'
        );
      }

      if (patientUsers.length === 1) {
        await notifyUser(
          patientUsers[0].id,
          'Appointment scheduled',
          'Admin assigned your doctor and time slot.',
          'appointment'
        );
      }

      await auditLog(
        req.user.id,
        'Appointment request assigned',
        'appointments',
        id,
        req
      );

    } catch (notificationError) {
      console.error(
        'Appointment notification or audit failed:',
        notificationError.message
      );
    }

    return res.json({
      message: 'Doctor and time slot assigned.',
    });

  } catch (error) {
    next(error);
  }
});

router.get('/departments', async (req, res, next) => {
  try {
    const [rows] = await db.query('SELECT * FROM departments ORDER BY name');
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

async function getStaffUserId(staffId) {
  const [rows] = await db.query(
    `SELECT u.id FROM hospital_staff hs
     JOIN rbac_users u ON LOWER(u.email) = LOWER(hs.email) AND u.role = 'Staff'
     WHERE hs.id = ? LIMIT 1`,
    [staffId]
  );
  return rows[0]?.id || null;
}

router.get('/staff', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT hs.*, dep.name AS department_name
       FROM hospital_staff hs
       LEFT JOIN departments dep ON dep.id = hs.department_id
       ORDER BY hs.id DESC`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.post('/staff', async (req, res, next) => {
  try {
    const name = sanitizeString(req.body.name);
    const role = sanitizeString(req.body.role);
    const email = normalizeEmail(req.body.email);
    const phone = sanitizeString(req.body.phone) || '';
    const shift = sanitizeString(req.body.shift) || 'Morning (09:00 - 17:00)';
    const assignedArea = sanitizeString(req.body.assigned_area) || 'General Ward';
    const designation = sanitizeString(req.body.designation) || role;
    const departmentId = parseId(req.body.department_id) || null;
    const joiningDate = sanitizeString(req.body.joining_date) || null;
    const status = sanitizeString(req.body.status) || 'Active';

    if (!name || !role || !email) {
      return badRequest(res, 'Name, role, and email are required.');
    }

    const [result] = await db.query(
      `INSERT INTO hospital_staff
        (staff_code, name, role, designation, department_id, shift, assigned_area, phone, email, joining_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURDATE()), ?)`,
      [null, name, role, designation, departmentId, shift, assignedArea, phone, email, joiningDate, status]
    );
    const staffCode = buildCode('STF-', result.insertId);
    await db.query('UPDATE hospital_staff SET staff_code = ? WHERE id = ?', [staffCode, result.insertId]);

    // Ensure an rbac_users login exists for this staff member
    const [existingUser] = await db.query('SELECT id FROM rbac_users WHERE email = ? LIMIT 1', [email]);
    if (!existingUser.length) {
      const rawPassword = sanitizeString(req.body.password) || 'Staff@123';
      const passwordHash = await hashPassword(rawPassword);
      const [uRes] = await db.query(
        `INSERT INTO rbac_users (user_code, role, full_name, email, password_hash, mobile)
         VALUES (?, 'Staff', ?, ?, ?, ?)`,
        [null, name, email, passwordHash, phone]
      );
      await db.query('UPDATE rbac_users SET user_code = ? WHERE id = ?', [buildCode('STF-U-', uRes.insertId), uRes.insertId]);
    }

    await auditLog(req.user.id, 'Staff created', 'hospital_staff', result.insertId, req);
    res.status(201).json({ id: result.insertId, staff_code: staffCode });
  } catch (error) {
    next(error);
  }
});

router.put('/staff/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'Valid staff id is required.');
  try {
    const name = sanitizeString(req.body.name);
    const role = sanitizeString(req.body.role);
    const email = normalizeEmail(req.body.email);
    const phone = sanitizeString(req.body.phone) || '';
    const shift = sanitizeString(req.body.shift) || 'Morning (09:00 - 17:00)';
    const assignedArea = sanitizeString(req.body.assigned_area) || 'General Ward';
    const designation = sanitizeString(req.body.designation) || role;
    const departmentId = parseId(req.body.department_id) || null;
    const joiningDate = sanitizeString(req.body.joining_date) || null;
    const status = sanitizeString(req.body.status) || 'Active';

    const [existing] = await db.query('SELECT email FROM hospital_staff WHERE id = ?', [id]);
    if (!existing.length) return res.status(404).json({ error: 'Staff member not found.' });

    await db.query(
      `UPDATE hospital_staff
       SET name = ?, role = ?, designation = ?, department_id = ?, shift = ?, assigned_area = ?,
           phone = ?, email = ?, joining_date = COALESCE(?, joining_date), status = ?
       WHERE id = ?`,
      [name, role, designation, departmentId, shift, assignedArea, phone, email, joiningDate, status, id]
    );

    if (existing[0].email) {
      await db.query(
        `UPDATE rbac_users SET full_name = ?, email = ?, mobile = ? WHERE role = 'Staff' AND LOWER(email) = LOWER(?)`,
        [name, email, phone, existing[0].email]
      );
    }

    await auditLog(req.user.id, 'Staff updated', 'hospital_staff', id, req);
    res.json({ message: 'Staff member updated successfully.' });
  } catch (error) {
    next(error);
  }
});

router.delete('/staff/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'Valid staff id is required.');
  try {
    const [existing] = await db.query('SELECT email FROM hospital_staff WHERE id = ?', [id]);
    if (!existing.length) return res.status(404).json({ error: 'Staff member not found.' });
    await db.query('DELETE FROM hospital_staff WHERE id = ?', [id]);
    await auditLog(req.user.id, 'Staff deleted', 'hospital_staff', id, req);
    res.json({ message: 'Staff member removed.' });
  } catch (error) {
    next(error);
  }
});

// ─── ADMIN STAFF SCHEDULES ────────────────────────────────────
router.get('/staff-schedules', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT ss.*, hs.name AS staff_name, hs.staff_code, hs.role AS staff_role
       FROM staff_schedules ss
       JOIN hospital_staff hs ON hs.id = ss.staff_id
       ORDER BY ss.schedule_date DESC, hs.name ASC
       LIMIT 200`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.post('/staff-schedules', async (req, res, next) => {
  try {
    const staffId = parseId(req.body.staff_id);
    const scheduleDate = sanitizeString(req.body.schedule_date);
    const shiftName = sanitizeString(req.body.shift_name) || 'Morning Shift';
    const shiftStart = sanitizeString(req.body.shift_start) || '09:00:00';
    const shiftEnd = sanitizeString(req.body.shift_end) || '17:00:00';
    const department = sanitizeString(req.body.department) || '';
    const assignedArea = sanitizeString(req.body.assigned_area) || '';
    const isDayOff = req.body.is_day_off ? 1 : 0;
    const notes = sanitizeString(req.body.notes) || null;

    if (!staffId || !scheduleDate) {
      return badRequest(res, 'Staff member and schedule date are required.');
    }

    await db.query(
      `INSERT INTO staff_schedules
        (staff_id, schedule_date, shift_name, shift_start, shift_end, department, assigned_area, is_day_off, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         shift_name = VALUES(shift_name), shift_start = VALUES(shift_start), shift_end = VALUES(shift_end),
         department = VALUES(department), assigned_area = VALUES(assigned_area),
         is_day_off = VALUES(is_day_off), notes = VALUES(notes)`,
      [staffId, scheduleDate, shiftName, shiftStart, shiftEnd, department, assignedArea, isDayOff, notes]
    );

    const userId = await getStaffUserId(staffId);
    await notifyUser(
      userId,
      'Shift Schedule Assigned',
      `Your schedule for ${scheduleDate} is set to ${isDayOff ? 'Day Off' : `${shiftName} (${shiftStart} - ${shiftEnd})`} in ${assignedArea || department || 'Hospital'}.`,
      'shift'
    );
    await auditLog(req.user.id, 'Staff schedule assigned', 'staff_schedules', staffId, req);
    res.status(201).json({ message: 'Staff schedule saved successfully.' });
  } catch (error) {
    next(error);
  }
});

router.put('/staff-schedules/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'Valid schedule id is required.');
  try {
    const shiftName = sanitizeString(req.body.shift_name) || 'Morning Shift';
    const shiftStart = sanitizeString(req.body.shift_start) || '09:00:00';
    const shiftEnd = sanitizeString(req.body.shift_end) || '17:00:00';
    const department = sanitizeString(req.body.department) || '';
    const assignedArea = sanitizeString(req.body.assigned_area) || '';
    const isDayOff = req.body.is_day_off ? 1 : 0;
    const notes = sanitizeString(req.body.notes) || null;

    await db.query(
      `UPDATE staff_schedules
       SET shift_name = ?, shift_start = ?, shift_end = ?, department = ?, assigned_area = ?, is_day_off = ?, notes = ?
       WHERE id = ?`,
      [shiftName, shiftStart, shiftEnd, department, assignedArea, isDayOff, notes, id]
    );
    await auditLog(req.user.id, 'Staff schedule updated', 'staff_schedules', id, req);
    res.json({ message: 'Schedule updated successfully.' });
  } catch (error) {
    next(error);
  }
});

router.delete('/staff-schedules/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'Valid schedule id is required.');
  try {
    await db.query('DELETE FROM staff_schedules WHERE id = ?', [id]);
    await auditLog(req.user.id, 'Staff schedule deleted', 'staff_schedules', id, req);
    res.json({ message: 'Schedule deleted.' });
  } catch (error) {
    next(error);
  }
});

// ─── ADMIN STAFF TASKS (ASSIGN WORK) ──────────────────────────
router.get('/staff-tasks', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT st.*, hs.name AS staff_name, hs.staff_code, hs.role AS staff_role
       FROM staff_tasks st
       JOIN hospital_staff hs ON hs.id = st.staff_id
       ORDER BY st.created_at DESC`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.post('/staff-tasks', async (req, res, next) => {
  try {
    const staffId = parseId(req.body.staff_id);
    const title = sanitizeString(req.body.title);
    const category = sanitizeString(req.body.category) || 'General Duty';
    const priority = sanitizeString(req.body.priority) || 'Medium';
    const dueDate = sanitizeString(req.body.due_date) || null;
    const description = sanitizeString(req.body.description) || '';

    if (!staffId || !title) {
      return badRequest(res, 'Staff member and task title are required.');
    }

    const [result] = await db.query(
      `INSERT INTO staff_tasks (staff_id, title, category, priority, description, due_date, status)
       VALUES (?, ?, ?, ?, ?, COALESCE(?, CURDATE()), 'Pending')`,
      [staffId, title, category, priority, description, dueDate]
    );

    const userId = await getStaffUserId(staffId);
    await notifyUser(userId, 'New Work Assigned', `Admin assigned a ${priority} priority task: "${title}".`, 'task');
    await auditLog(req.user.id, 'Staff task assigned', 'staff_tasks', result.insertId, req);
    res.status(201).json({ id: result.insertId, message: 'Work task assigned to staff member.' });
  } catch (error) {
    next(error);
  }
});

router.put('/staff-tasks/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'Valid task id is required.');
  try {
    const staffId = parseId(req.body.staff_id);
    const title = sanitizeString(req.body.title);
    const category = sanitizeString(req.body.category) || 'General Duty';
    const priority = sanitizeString(req.body.priority) || 'Medium';
    const status = sanitizeString(req.body.status) || 'Pending';
    const dueDate = sanitizeString(req.body.due_date) || null;
    const description = sanitizeString(req.body.description) || '';
    const completionNotes = sanitizeString(req.body.completion_notes) || null;

    await db.query(
      `UPDATE staff_tasks
       SET staff_id = COALESCE(?, staff_id), title = COALESCE(?, title), category = ?, priority = ?,
           status = ?, due_date = COALESCE(?, due_date), description = ?, completion_notes = ?
       WHERE id = ?`,
      [staffId, title, category, priority, status, dueDate, description, completionNotes, id]
    );
    await auditLog(req.user.id, 'Staff task updated by admin', 'staff_tasks', id, req);
    res.json({ message: 'Task updated successfully.' });
  } catch (error) {
    next(error);
  }
});

router.delete('/staff-tasks/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'Valid task id is required.');
  try {
    await db.query('DELETE FROM staff_tasks WHERE id = ?', [id]);
    await auditLog(req.user.id, 'Staff task deleted', 'staff_tasks', id, req);
    res.json({ message: 'Task deleted.' });
  } catch (error) {
    next(error);
  }
});

// ─── ADMIN STAFF ATTENDANCE ───────────────────────────────────
router.get('/staff-attendance', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT sa.*, hs.name AS staff_name, hs.staff_code, hs.role AS staff_role
       FROM staff_attendance sa
       JOIN hospital_staff hs ON hs.id = sa.staff_id
       ORDER BY sa.attendance_date DESC, hs.name ASC
       LIMIT 200`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.post('/staff-attendance', async (req, res, next) => {
  try {
    const staffId = parseId(req.body.staff_id);
    const attendanceDate = sanitizeString(req.body.attendance_date);
    const status = sanitizeString(req.body.status) || 'Present';
    const workingHours = Number(req.body.working_hours || 0);
    const notes = sanitizeString(req.body.notes) || null;

    if (!staffId || !attendanceDate) {
      return badRequest(res, 'Staff member and attendance date are required.');
    }

    const userId = (await getStaffUserId(staffId)) || req.user.id;
    await db.query(
      `INSERT INTO staff_attendance (staff_id, user_id, attendance_date, working_hours, status, notes)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE status = VALUES(status), working_hours = VALUES(working_hours), notes = VALUES(notes)`,
      [staffId, userId, attendanceDate, workingHours, status, notes]
    );
    await auditLog(req.user.id, 'Staff attendance recorded', 'staff_attendance', staffId, req);
    res.status(201).json({ message: 'Attendance saved.' });
  } catch (error) {
    next(error);
  }
});

router.put('/staff-attendance/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'Valid attendance id is required.');
  try {
    const status = sanitizeString(req.body.status) || 'Present';
    const workingHours = Number(req.body.working_hours || 0);
    const notes = sanitizeString(req.body.notes) || null;
    await db.query('UPDATE staff_attendance SET status = ?, working_hours = ?, notes = ? WHERE id = ?', [
      status,
      workingHours,
      notes,
      id,
    ]);
    await auditLog(req.user.id, 'Staff attendance updated', 'staff_attendance', id, req);
    res.json({ message: 'Attendance updated.' });
  } catch (error) {
    next(error);
  }
});

// ─── ADMIN STAFF LEAVES ───────────────────────────────────────
router.get('/staff-leaves', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT sl.*, hs.name AS staff_name, hs.staff_code, hs.role AS staff_role,
              hs.casual_leave_balance, hs.sick_leave_balance, hs.emergency_leave_balance
       FROM staff_leaves sl
       JOIN hospital_staff hs ON hs.id = sl.staff_id
       ORDER BY FIELD(sl.status, 'Pending', 'Approved', 'Rejected'), sl.applied_at DESC`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.put('/staff-leaves/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'Valid leave id is required.');
  try {
    const status = sanitizeString(req.body.status);
    const adminRemarks = sanitizeString(req.body.admin_remarks) || null;
    if (!['Pending', 'Approved', 'Rejected'].includes(status)) {
      return badRequest(res, 'Status must be Pending, Approved, or Rejected.');
    }

    const [existing] = await db.query('SELECT * FROM staff_leaves WHERE id = ?', [id]);
    if (!existing.length) return res.status(404).json({ error: 'Leave request not found.' });
    const leave = existing[0];

    await db.query('UPDATE staff_leaves SET status = ?, admin_remarks = ?, reviewed_by = ? WHERE id = ?', [
      status,
      adminRemarks,
      req.user.id,
      id,
    ]);

    if (leave.status !== 'Approved' && status === 'Approved') {
      const col =
        leave.leave_type === 'Casual'
          ? 'casual_leave_balance'
          : leave.leave_type === 'Sick'
            ? 'sick_leave_balance'
            : leave.leave_type === 'Emergency'
              ? 'emergency_leave_balance'
              : null;
      if (col) {
        await db.query(`UPDATE hospital_staff SET ${col} = GREATEST(0, ${col} - ?) WHERE id = ?`, [
          leave.total_days || 1,
          leave.staff_id,
        ]);
      }
    }

    const userId = await getStaffUserId(leave.staff_id);
    await notifyUser(
      userId,
      `Leave Request ${status}`,
      `Your ${leave.leave_type} leave request (${leave.total_days} day(s)) was ${status}.${adminRemarks ? ` Note: ${adminRemarks}` : ''}`,
      'leave'
    );
    await auditLog(req.user.id, `Staff leave ${status}`, 'staff_leaves', id, req);
    res.json({ message: `Leave request marked as ${status}.` });
  } catch (error) {
    next(error);
  }
});

// ─── ADMIN STAFF SALARIES ─────────────────────────────────────
router.get('/staff-salaries', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT ss.*, hs.name AS staff_name, hs.staff_code, hs.role AS staff_role
       FROM staff_salary ss
       JOIN hospital_staff hs ON hs.id = ss.staff_id
       ORDER BY ss.month DESC, hs.name ASC`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.post('/staff-salaries', async (req, res, next) => {
  try {
    const staffId = parseId(req.body.staff_id);
    const month = sanitizeString(req.body.month);
    const basic = Number(req.body.basic_salary || 0);
    const hra = Number(req.body.hra || 0);
    const transport = Number(req.body.transport_allowance || 0);
    const medical = Number(req.body.medical_allowance || 0);
    const pf = Number(req.body.pf_deduction || 0);
    const tax = Number(req.body.tax_deduction || 0);
    const other = Number(req.body.other_deductions || 0);
    const netSalary = Math.max(0, basic + hra + transport + medical - (pf + tax + other));
    const paymentStatus = sanitizeString(req.body.payment_status) || 'Pending';
    const paymentDate = paymentStatus === 'Paid' ? sanitizeString(req.body.payment_date) || new Date().toISOString().slice(0, 10) : null;

    if (!staffId || !month) {
      return badRequest(res, 'Staff member and month (YYYY-MM) are required.');
    }

    await db.query(
      `INSERT INTO staff_salary
        (staff_id, month, basic_salary, hra, transport_allowance, medical_allowance,
         pf_deduction, tax_deduction, other_deductions, net_salary, payment_status, payment_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         basic_salary = VALUES(basic_salary), hra = VALUES(hra),
         transport_allowance = VALUES(transport_allowance), medical_allowance = VALUES(medical_allowance),
         pf_deduction = VALUES(pf_deduction), tax_deduction = VALUES(tax_deduction),
         other_deductions = VALUES(other_deductions), net_salary = VALUES(net_salary),
         payment_status = VALUES(payment_status), payment_date = VALUES(payment_date)`,
      [staffId, month, basic, hra, transport, medical, pf, tax, other, netSalary, paymentStatus, paymentDate]
    );

    const userId = await getStaffUserId(staffId);
    await notifyUser(userId, 'Payslip Updated', `Your payslip for ${month} (Net: ₹${netSalary.toLocaleString('en-IN')}, Status: ${paymentStatus}) has been updated by Admin.`, 'general');
    await auditLog(req.user.id, 'Staff salary saved', 'staff_salary', staffId, req);
    res.status(201).json({ message: 'Staff salary saved.', net_salary: netSalary });
  } catch (error) {
    next(error);
  }
});

router.put('/staff-salaries/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'Valid salary id is required.');
  try {
    const basic = Number(req.body.basic_salary || 0);
    const hra = Number(req.body.hra || 0);
    const transport = Number(req.body.transport_allowance || 0);
    const medical = Number(req.body.medical_allowance || 0);
    const pf = Number(req.body.pf_deduction || 0);
    const tax = Number(req.body.tax_deduction || 0);
    const other = Number(req.body.other_deductions || 0);
    const netSalary = Math.max(0, basic + hra + transport + medical - (pf + tax + other));
    const paymentStatus = sanitizeString(req.body.payment_status) || 'Pending';
    const paymentDate = paymentStatus === 'Paid' ? sanitizeString(req.body.payment_date) || new Date().toISOString().slice(0, 10) : null;

    await db.query(
      `UPDATE staff_salary
       SET basic_salary = ?, hra = ?, transport_allowance = ?, medical_allowance = ?,
           pf_deduction = ?, tax_deduction = ?, other_deductions = ?, net_salary = ?,
           payment_status = ?, payment_date = ?
       WHERE id = ?`,
      [basic, hra, transport, medical, pf, tax, other, netSalary, paymentStatus, paymentDate, id]
    );
    await auditLog(req.user.id, 'Staff salary updated', 'staff_salary', id, req);
    res.json({ message: 'Staff salary updated.', net_salary: netSalary });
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

// ADMIN STAFF COMPLAINT MANAGEMENT

router.get('/staff-complaints', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT sc.*,
              hs.name AS staff_name,
              hs.staff_code,
              hs.designation,
              dep.name AS department_name
       FROM staff_complaints sc
       JOIN hospital_staff hs ON hs.id = sc.staff_id
       LEFT JOIN departments dep
         ON dep.id = hs.department_id
       ORDER BY sc.submitted_at DESC`
    );

    res.json(rows);

  } catch (error) {
    next(error);
  }
});

router.put('/staff-complaints/:id', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);

    if (!id) {
      return badRequest(res, 'Valid complaint ID is required.');
    }

    const status = sanitizeString(req.body.status);
    const adminResponse = sanitizeString(req.body.admin_response);
    const resolutionNotes = sanitizeString(req.body.resolution_notes);

    const allowedStatuses = [
      'Pending',
      'Under Review',
      'In Progress',
      'Resolved',
      'Rejected'
    ];

    if (!allowedStatuses.includes(status)) {
      return badRequest(res, 'Invalid complaint status.');
    }

    if (
      ['Resolved', 'Rejected'].includes(status) &&
      !adminResponse
    ) {
      return badRequest(res, 'Admin response is required.');
    }

    const [existing] = await db.query(
      'SELECT * FROM staff_complaints WHERE id = ?',
      [id]
    );

    if (!existing.length) {
      return res.status(404).json({
        error: 'Staff complaint not found.'
      });
    }

    await db.query(
      `UPDATE staff_complaints
       SET status = ?,
           admin_response = ?,
           resolution_notes = ?
       WHERE id = ?`,
      [
        status,
        adminResponse,
        resolutionNotes,
        id
      ]
    );

    await auditLog(
      req.user.id,
      'Staff complaint updated',
      'staff_complaints',
      id,
      req
    );

    res.json({
      message: 'Staff complaint updated successfully.'
    });

  } catch (error) {
    next(error);
  }
});

module.exports = router;