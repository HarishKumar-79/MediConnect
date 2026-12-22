const express = require('express');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { badRequest, parseId, sanitizeString } = require('../utils/controllerHelpers');
const { hashPassword, verifyPassword } = require('../utils/auth');
const {
  USER_SELECT,
  auditLog,
  findStaffForUser,
  isStrongPassword,
  notifyUser,
} = require('../utils/rbacHelpers');

const router = express.Router();
router.use(authenticate, authorize('Staff'));

// ─── Helper ──────────────────────────────────────────────────
router.use(async (req, res, next) => {
  try {
    const staff = await findStaffForUser(req.user);

    if (!staff || !staff.id) {
      return res.status(403).json({
        error: 'Staff profile is not linked to this account.'
      });
    }

    if (staff.status !== 'Active') {
      return res.status(403).json({
        error: 'Your staff account is inactive.'
      });
    }

    req.staff = staff;
    next();

  } catch (error) {
    next(error);
  }
});

async function requireStaff(req, res) {
  return req.staff;
}

// ─── DASHBOARD ───────────────────────────────────────────────
router.get('/dashboard', async (req, res, next) => {
  try {
    const staff = await requireStaff(req, res);
    const staffId = staff ? staff.id : 0;

    const [[taskCounts], [complaintCounts], [doctorCount], [patientCount], [todayAttendance], [todaySchedule], [leaveBalance], [pendingLeaves], [unreadNotifs]] = await Promise.all([
      db.query(
        `SELECT 
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending,
          SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END) AS in_progress,
          SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed
         FROM staff_tasks WHERE staff_id = ?`,
        [staffId]
      ),
      db.query(
        `SELECT 
          COUNT(*) AS total,
          SUM(CASE WHEN status <> 'Resolved' THEN 1 ELSE 0 END) AS pending
         FROM complaints WHERE assigned_staff_id = ?`,
        [staffId]
      ),
      db.query("SELECT COUNT(*) AS total FROM doctors WHERE status = 'active'"),
      db.query('SELECT COUNT(*) AS total FROM patients'),
      db.query(
        `SELECT * FROM staff_attendance WHERE staff_id = ? AND attendance_date = CURDATE() LIMIT 1`,
        [staffId]
      ),
      db.query(
        `SELECT * FROM staff_schedules WHERE staff_id = ? AND schedule_date = CURDATE() LIMIT 1`,
        [staffId]
      ),
      db.query(
        `SELECT casual_leave_balance, sick_leave_balance, emergency_leave_balance FROM hospital_staff WHERE id = ?`,
        [staffId]
      ),
      db.query(
        `SELECT COUNT(*) AS count FROM staff_leaves WHERE staff_id = ? AND status = 'Pending'`,
        [staffId]
      ),
      db.query(
        `SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0`,
        [req.user.id]
      ),
    ]);

    const attendance = todayAttendance[0] || null;
    const schedule = todaySchedule[0] || null;
    const leaves = leaveBalance[0] || { casual_leave_balance: 12, sick_leave_balance: 10, emergency_leave_balance: 5 };

    res.json({
      staff,
      attendance,
      todaySchedule: schedule,
      leaveBalance: leaves,
      cards: {
        totalDuties: Number(taskCounts[0]?.total || 0),
        pendingDuties: Number(taskCounts[0]?.pending || 0),
        inProgressDuties: Number(taskCounts[0]?.in_progress || 0),
        completedDuties: Number(taskCounts[0]?.completed || 0),
        assignedTickets: Number(complaintCounts[0]?.total || 0),
        pendingTickets: Number(complaintCounts[0]?.pending || 0),
        pendingLeaves: Number(pendingLeaves[0]?.count || 0),
        unreadNotifications: Number(unreadNotifs[0]?.count || 0),
      },
    });
  } catch (error) {
    next(error);
  }
});

// ─── PROFILE ─────────────────────────────────────────────────
router.get('/profile', async (req, res, next) => {
  try {
    const staff = await requireStaff(req, res);
    res.json({ account: req.user, staff });
  } catch (error) {
    next(error);
  }
});

router.put('/profile', async (req, res, next) => {
  let connection;

  try {
    const staff = await requireStaff(req, res);
    if (!staff) return;

    if (!staff.id) {
      return res.status(404).json({
        error: 'Staff profile is not linked.'
      });
    }

    const fullName = sanitizeString(
      req.body.full_name ?? req.user.full_name
    );

    const mobile = sanitizeString(
      req.body.mobile ?? req.body.phone ?? req.user.mobile
    );

    const gender = sanitizeString(
      req.body.gender ?? req.user.gender
    ) || null;

    const dob = sanitizeString(
      req.body.dob ?? req.user.dob
    ) || null;

    const bloodGroup = sanitizeString(
      req.body.blood_group ?? req.user.blood_group
    ) || null;

    const address = sanitizeString(
      req.body.address ?? req.user.address
    );

    const emergencyContact = sanitizeString(
      req.body.emergency_contact ??
      req.user.emergency_contact
    );

    if (!fullName || fullName.length > 120) {
      return badRequest(res, 'A valid full name is required.');
    }

    if (mobile && !/^[0-9+\-()\s]{7,20}$/.test(mobile)) {
      return badRequest(res, 'Invalid mobile number.');
    }

    if (
      bloodGroup &&
      !['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
        .includes(bloodGroup)
    ) {
      return badRequest(res, 'Invalid blood group.');
    }

    let birthDate = null;

    if (dob) {
      birthDate = dob.slice(0, 10);

      const parsedDate = new Date(
        birthDate + 'T00:00:00Z'
      );

      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) ||
        Number.isNaN(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== birthDate ||
        parsedDate > new Date()
      ) {
        return badRequest(res, 'Invalid date of birth.');
      }
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    await connection.query(
      `UPDATE rbac_users
       SET full_name = ?,
           mobile = ?,
           gender = ?,
           dob = ?,
           blood_group = ?,
           address = ?,
           emergency_contact = ?
       WHERE id = ? AND role = 'Staff'`,
      [
        fullName,
        mobile,
        gender,
        birthDate,
        bloodGroup,
        address,
        emergencyContact,
        req.user.id
      ]
    );

    await connection.query(
      `UPDATE hospital_staff
       SET name = ?, phone = ?
       WHERE id = ?`,
      [fullName, mobile, staff.id]
    );

    await connection.commit();

    await auditLog(
      req.user.id,
      'Staff profile updated',
      'hospital_staff',
      staff.id,
      req
    );

    const [rows] = await connection.query(
      `SELECT ${USER_SELECT}
       FROM rbac_users WHERE id = ?`,
      [req.user.id]
    );

    res.json(rows[0]);

  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    next(error);

  } finally {
    if (connection) {
      connection.release();
    }
  }
});

router.put('/profile/password', async (req, res, next) => {
  try {
    if (!isStrongPassword(req.body.new_password)) {
      return badRequest(res, 'New password must be at least 8 characters with uppercase, lowercase, and a number.');
    }
    if (req.body.new_password !== req.body.confirm_password && req.body.confirm_password) {
      return badRequest(res, 'New password and confirm password do not match.');
    }
    const [rows] = await db.query('SELECT password_hash FROM rbac_users WHERE id = ?', [req.user.id]);
    if (!(await verifyPassword(req.body.current_password, rows[0].password_hash))) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }
    await db.query('UPDATE rbac_users SET password_hash = ? WHERE id = ?', [
      await hashPassword(req.body.new_password),
      req.user.id,
    ]);
    await auditLog(req.user.id, 'Staff password changed', 'rbac_users', req.user.id, req);
    res.clearCookie('token');
    res.clearCookie('token_staff');
    res.json({ message: 'Password changed successfully. Please login again.' });
  } catch (error) {
    next(error);
  }
});

// ─── ATTENDANCE ──────────────────────────────────────────────
router.get('/attendance', async (req, res, next) => {
  try {
    const staff = await requireStaff(req, res);
    const staffId = staff.id;

    const [[todayRecord], [monthlyStats], [history]] = await Promise.all([
      db.query(
        `SELECT * FROM staff_attendance WHERE staff_id = ? AND attendance_date = CURDATE() LIMIT 1`,
        [staffId]
      ),
      db.query(
        `SELECT 
          COUNT(*) AS total_days,
          SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present_days,
          SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent_days,
          SUM(CASE WHEN status = 'Leave' THEN 1 ELSE 0 END) AS leave_days,
          SUM(CASE WHEN status = 'Half Day' THEN 1 ELSE 0 END) AS half_days,
          ROUND(AVG(CASE WHEN working_hours > 0 THEN working_hours ELSE NULL END), 2) AS avg_hours
         FROM staff_attendance
         WHERE staff_id = ? AND MONTH(attendance_date) = MONTH(CURDATE()) AND YEAR(attendance_date) = YEAR(CURDATE())`,
        [staffId]
      ),
      db.query(
        `SELECT * FROM staff_attendance WHERE staff_id = ? ORDER BY attendance_date DESC LIMIT 60`,
        [staffId]
      ),
    ]);

    res.json({
      today: todayRecord[0] || null,
      monthly: monthlyStats[0] || {},
      history,
    });
  } catch (error) {
    next(error);
  }
});

router.post('/attendance/check-in', async (req, res, next) => {
  try {
    const staff = await requireStaff(req, res);
    const [existing] = await db.query(
      `SELECT * FROM staff_attendance WHERE staff_id = ? AND attendance_date = CURDATE()`,
      [staff.id]
    );

    if (existing.length && existing[0].check_in_time) {
      return res.status(400).json({ error: 'You have already checked in today.' });
    }

    if (existing.length) {
      await db.query(
        `UPDATE staff_attendance SET check_in_time = NOW(), status = 'Present' WHERE id = ?`,
        [existing[0].id]
      );
    } else {
      await db.query(
        `INSERT INTO staff_attendance (staff_id, user_id, attendance_date, check_in_time, status) VALUES (?, ?, CURDATE(), NOW(), 'Present')`,
        [staff.id, req.user.id]
      );
    }

    await auditLog(req.user.id, 'Staff checked in', 'staff_attendance', staff.id, req);
    const [record] = await db.query(
      `SELECT * FROM staff_attendance WHERE staff_id = ? AND attendance_date = CURDATE()`,
      [staff.id]
    );
    res.json({ message: 'Checked in successfully!', attendance: record[0] });
  } catch (error) {
    next(error);
  }
});

router.post('/attendance/check-out', async (req, res, next) => {
  try {
    const staff = await requireStaff(req, res);
    const [existing] = await db.query(
      `SELECT * FROM staff_attendance WHERE staff_id = ? AND attendance_date = CURDATE()`,
      [staff.id]
    );

    if (!existing.length || !existing[0].check_in_time) {
      return res.status(400).json({ error: 'Please check in first before checking out.' });
    }
    if (existing[0].check_out_time) {
      return res.status(400).json({ error: 'You have already checked out today.' });
    }

    await db.query(
      `UPDATE staff_attendance 
       SET check_out_time = NOW(), 
           working_hours = ROUND(TIMESTAMPDIFF(MINUTE, check_in_time, NOW()) / 60, 2)
       WHERE id = ?`,
      [existing[0].id]
    );

    await auditLog(req.user.id, 'Staff checked out', 'staff_attendance', staff.id, req);
    const [record] = await db.query(
      `SELECT * FROM staff_attendance WHERE staff_id = ? AND attendance_date = CURDATE()`,
      [staff.id]
    );
    res.json({ message: 'Checked out successfully!', attendance: record[0] });
  } catch (error) {
    next(error);
  }
});

// ─── SCHEDULE ────────────────────────────────────────────────
router.get('/schedule', async (req, res, next) => {
  try {
    const staff = await requireStaff(req, res);
    const [schedules] = await db.query(
      `SELECT * FROM staff_schedules WHERE staff_id = ? AND schedule_date >= CURDATE() ORDER BY schedule_date ASC LIMIT 14`,
      [staff.id]
    );
    const [weekSchedule] = await db.query(
      `SELECT * FROM staff_schedules 
       WHERE staff_id = ? AND schedule_date BETWEEN DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY) AND DATE_ADD(DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY), INTERVAL 6 DAY)
       ORDER BY schedule_date ASC`,
      [staff.id]
    );
    res.json({ upcoming: schedules, thisWeek: weekSchedule });
  } catch (error) {
    next(error);
  }
});

// ─── LEAVE REQUESTS ──────────────────────────────────────────
router.get('/leaves', async (req, res, next) => {
  try {
    const staff = await requireStaff(req, res);
    const [[leaves], [balance]] = await Promise.all([
      db.query(
        `SELECT * FROM staff_leaves WHERE staff_id = ? ORDER BY applied_at DESC`,
        [staff.id]
      ),
      db.query(
        `SELECT casual_leave_balance, sick_leave_balance, emergency_leave_balance FROM hospital_staff WHERE id = ?`,
        [staff.id]
      ),
    ]);
    res.json({
      leaves,
      balance: balance[0] || { casual_leave_balance: 12, sick_leave_balance: 10, emergency_leave_balance: 5 },
    });
  } catch (error) {
    next(error);
  }
});

router.post('/leaves', async (req, res, next) => {
  try {
    const staff = await requireStaff(req, res);
    const leaveType = sanitizeString(req.body.leave_type);
    const startDate = sanitizeString(req.body.start_date);
    const endDate = sanitizeString(req.body.end_date);
    const reason = sanitizeString(req.body.reason);

    if (!leaveType || !startDate || !endDate || !reason) {
      return badRequest(res, 'Leave type, start date, end date, and reason are required.');
    }

    if (new Date(endDate) < new Date(startDate)) {
      return badRequest(res, 'End date cannot be before start date.');
    }

    const totalDays = Math.ceil((new Date(endDate) - new Date(startDate)) / (1000 * 60 * 60 * 24)) + 1;

    const [result] = await db.query(
      `INSERT INTO staff_leaves (staff_id, user_id, leave_type, start_date, end_date, total_days, reason) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [staff.id, req.user.id, leaveType, startDate, endDate, totalDays, reason]
    );

    await auditLog(req.user.id, 'Leave request submitted', 'staff_leaves', result.insertId, req);
    res.status(201).json({ id: result.insertId, message: 'Leave request submitted successfully. Waiting for admin approval.' });
  } catch (error) {
    next(error);
  }
});

// ─── TASKS ───────────────────────────────────────────────────
router.get('/tasks', async (req, res, next) => {
  try {
    const staff = await requireStaff(req, res);
    const staffId = staff ? staff.id : 0;
    const [rows] = await db.query(
      `SELECT * FROM staff_tasks WHERE staff_id = ? ORDER BY 
        CASE status 
          WHEN 'Urgent' THEN 1 
          WHEN 'High' THEN 2 
          WHEN 'Medium' THEN 3 
          ELSE 4 
        END,
        created_at DESC`,
      [staffId]
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.post('/tasks', async (req, res, next) => {
  try {
    const staff = await requireStaff(req, res);
    const title = sanitizeString(req.body.title);
    const category = sanitizeString(req.body.category) || 'General Duty';
    const priority = sanitizeString(req.body.priority) || 'Medium';
    const description = sanitizeString(req.body.description);
    const dueDate = sanitizeString(req.body.due_date) || null;

    if (!title) {
      return badRequest(res, 'Task title is required.');
    }

    const [result] = await db.query(
      `INSERT INTO staff_tasks (staff_id, title, category, priority, description, due_date, status)
       VALUES (?, ?, ?, ?, ?, COALESCE(?, CURDATE()), 'Pending')`,
      [staff.id, title, category, priority, description, dueDate]
    );

    await auditLog(req.user.id, 'Duty task logged', 'staff_tasks', result.insertId, req);
    res.status(201).json({ id: result.insertId, message: 'Duty task logged successfully.' });
  } catch (error) {
    next(error);
  }
});

router.put('/tasks/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'Valid task id is required.');
  try {
    const staff = await requireStaff(req, res);
    const status = sanitizeString(req.body.status) || 'Completed';
    const completionNotes = sanitizeString(req.body.completion_notes);

    const [result] = await db.query(
      'UPDATE staff_tasks SET status = ?, completion_notes = ? WHERE id = ? AND staff_id = ?',
      [status, completionNotes, id, staff.id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Task not found or not assigned to you.' });
    }

    await auditLog(req.user.id, `Task marked ${status}`, 'staff_tasks', id, req);
    res.json({ message: `Task status updated to ${status}.` });
  } catch (error) {
    next(error);
  }
});

// ─── SALARY / PAYSLIPS ──────────────────────────────────────
router.get('/salary', async (req, res, next) => {
  try {
    const staff = await requireStaff(req, res);
    const [currentMonth] = await db.query(
      `SELECT * FROM staff_salary WHERE staff_id = ? AND month = DATE_FORMAT(CURDATE(), '%Y-%m') LIMIT 1`,
      [staff.id]
    );
    const [history] = await db.query(
      `SELECT * FROM staff_salary WHERE staff_id = ? ORDER BY month DESC`,
      [staff.id]
    );
    res.json({
      current: currentMonth[0] || null,
      history,
    });
  } catch (error) {
    next(error);
  }
});

// ─── NOTIFICATIONS ──────────────────────────────────────────
router.get('/notifications', async (req, res, next) => {
  try {
    const [notifications] = await db.query(
      `SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`,
      [req.user.id]
    );
    res.json(notifications);
  } catch (error) {
    next(error);
  }
});

router.put('/notifications/:id/read', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'Valid notification id is required.');
  try {
    await db.query(
      `UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`,
      [id, req.user.id]
    );
    res.json({ message: 'Notification marked as read.' });
  } catch (error) {
    next(error);
  }
});

router.put('/notifications/read-all', async (req, res, next) => {
  try {
    await db.query(
      `UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0`,
      [req.user.id]
    );
    res.json({ message: 'All notifications marked as read.' });
  } catch (error) {
    next(error);
  }
});

// ─── COMPLAINTS (ASSIGNED TICKETS) ──────────────────────────
router.get('/complaints', async (req, res, next) => {
  try {
    const staff = await requireStaff(req, res);
    const [rows] = await db.query(
      `SELECT c.*, d.name AS doctor_name, dep.name AS department_name
       FROM complaints c
       JOIN doctors d ON d.id = c.doctor_id
       LEFT JOIN departments dep ON dep.id = d.department_id
       WHERE c.assigned_staff_id = ?
       ORDER BY c.updated_at DESC`,
      [staff.id]
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.put('/complaints/:id', async (req, res, next) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, 'Valid complaint id is required.');
  try {
    const staff = await requireStaff(req, res);
    const status = sanitizeString(req.body.status) || 'In Progress';
    const resolutionNotes = sanitizeString(req.body.resolution_notes);

    const [result] = await db.query(
      'UPDATE complaints SET status = ?, resolution_notes = ? WHERE id = ? AND assigned_staff_id = ?',
      [status, resolutionNotes, id, staff.id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Complaint ticket not found or not assigned to you.' });
    }

    await db.query(
      'INSERT INTO complaint_status_history (complaint_id, status, note, changed_by) VALUES (?, ?, ?, ?)',
      [id, status, resolutionNotes, req.user.id]
    );

    await auditLog(req.user.id, `Complaint updated to ${status}`, 'complaints', id, req);
    res.json({ message: 'Complaint ticket updated successfully.' });
  } catch (error) {
    next(error);
  }
});

// ─── DUTY ROSTER ─────────────────────────────────────────────
router.get('/roster', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT hs.id, hs.staff_code, hs.name, hs.role, hs.shift, hs.assigned_area, hs.phone, hs.status,
              hs.designation, dep.name AS department_name
       FROM hospital_staff hs
       LEFT JOIN departments dep ON dep.id = hs.department_id
       WHERE hs.status = 'Active'
       ORDER BY hs.role, hs.name`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

// ─── HOSPITAL DIRECTORY ──────────────────────────────────────
router.get('/directory', async (req, res, next) => {
  try {
    const [doctors] = await db.query(
      `SELECT d.id, d.doctor_code, d.name, d.specialization, d.phone, d.email, dep.name AS department_name
       FROM doctors d
       LEFT JOIN departments dep ON dep.id = d.department_id
       WHERE d.status = 'active'
       ORDER BY d.name`
    );
    const [departments] = await db.query('SELECT * FROM departments ORDER BY name');
    res.json({ doctors, departments });
  } catch (error) {
    next(error);
  }
});

// ─── HISTORY / AUDIT LOG ────────────────────────────────────
router.get('/history', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      'SELECT id, action, entity_type, entity_id, created_at FROM audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 100',
      [req.user.id]
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

// STAFF PERSONAL COMPLAINTS

router.get('/my-complaints', async (req, res, next) => {
  try {
    const staff = await requireStaff(req, res);
    if (!staff || !staff.id) return;

    const [rows] = await db.query(
      `SELECT * FROM staff_complaints
       WHERE staff_id = ?
       ORDER BY submitted_at DESC`,
      [staff.id]
    );

    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.post('/my-complaints', async (req, res, next) => {
  try {
    const staff = await requireStaff(req, res);
    if (!staff || !staff.id) return;

    const title = sanitizeString(req.body.title);
    const category = sanitizeString(req.body.category);
    const priority = sanitizeString(req.body.priority) || 'Medium';
    const description = sanitizeString(req.body.description);

    const allowedCategories = [
      'Salary Issue',
      'Leave Issue',
      'HR Complaint',
      'Workplace Issue',
      'Equipment Issue',
      'Management Issue',
      'Other'
    ];

    const allowedPriorities = [
      'Low',
      'Medium',
      'High',
      'Critical'
    ];

    if (!title || !description) {
      return badRequest(
        res,
        'Title and description are required.'
      );
    }

    if (title.length > 180) {
      return badRequest(res, 'Title is too long.');
    }

    if (!allowedCategories.includes(category)) {
      return badRequest(res, 'Invalid complaint category.');
    }

    if (!allowedPriorities.includes(priority)) {
      return badRequest(res, 'Invalid complaint priority.');
    }

    const [result] = await db.query(
      `INSERT INTO staff_complaints
       (staff_id, title, category, priority, description, status)
       VALUES (?, ?, ?, ?, ?, 'Pending')`,
      [
        staff.id,
        title,
        category,
        priority,
        description
      ]
    );

    await auditLog(
      req.user.id,
      'Staff complaint submitted',
      'staff_complaints',
      result.insertId,
      req
    );

    res.status(201).json({
      id: result.insertId,
      message: 'Complaint submitted successfully.'
    });

  } catch (error) {
    next(error);
  }
});

module.exports = router;