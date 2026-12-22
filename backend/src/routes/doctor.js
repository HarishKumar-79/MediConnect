const express = require('express');
const db = require('../config/db');

const {
  authenticate,
  authorize
} = require('../middleware/authMiddleware');

const {
  badRequest,
  parseId,
  sanitizeString
} = require('../utils/controllerHelpers');

const {
  hashPassword,
  verifyPassword
} = require('../utils/auth');

const {
  USER_SELECT,
  auditLog,
  buildCode,
  findDoctorForUser,
  isStrongPassword,
  notifyUser
} = require('../utils/rbacHelpers');

const router = express.Router();

router.use(authenticate, authorize('Doctor'));

// Find authenticated doctor's profile
async function requireDoctor(req, res) {
  const doctor = await findDoctorForUser(req.user);

  if (!doctor) {
    res.status(404).json({
      error: 'Doctor profile is not linked to this login email.'
    });

    return null;
  }

  return doctor;
}

// Escape HTML content
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Doctor Dashboard
router.get('/dashboard', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);

    if (!doctor) return;

    const [
      [todayRows],
      [pendingRows],
      [salaryRows],
      [pendingComplaints],
      [resolvedComplaints]
    ] = await Promise.all([
      db.query(
        `SELECT COUNT(*) AS total
         FROM appointments
         WHERE doctor_id = ?
         AND appt_date = CURDATE()`,
        [doctor.id]
      ),

      db.query(
        `SELECT COUNT(*) AS total
         FROM appointments
         WHERE doctor_id = ?
         AND appt_date = CURDATE()
         AND status = 'Scheduled'`,
        [doctor.id]
      ),

      db.query(
        `SELECT COALESCE(net_salary, 0) AS total
         FROM salaries
         WHERE doctor_id = ?`,
        [doctor.id]
      ),

      db.query(
        `SELECT COUNT(*) AS total
         FROM complaints
         WHERE doctor_id = ?
         AND status <> 'Resolved'`,
        [doctor.id]
      ),

      db.query(
        `SELECT COUNT(*) AS total
         FROM complaints
         WHERE doctor_id = ?
         AND status = 'Resolved'`,
        [doctor.id]
      )
    ]);

    res.json({
      doctor,
      cards: {
        todaysPatients: todayRows[0].total,
        pendingAppointments: pendingRows[0].total,
        salary: salaryRows[0]?.total || 0,
        pendingComplaints: pendingComplaints[0].total,
        resolvedComplaints: resolvedComplaints[0].total
      }
    });

  } catch (error) {
    next(error);
  }
});

// Get Doctor Profile
router.get('/profile', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);

    if (!doctor) return;

    const [salaryRows] = await db.query(
      'SELECT * FROM salaries WHERE doctor_id = ?',
      [doctor.id]
    );

    res.json({
      account: req.user,
      doctor,
      salary: salaryRows[0] || null
    });

  } catch (error) {
    next(error);
  }
});

// Update Doctor Profile
router.put('/profile', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);

    if (!doctor) return;

    const name = sanitizeString(
      req.body.name || req.body.full_name
    );

    const phone = sanitizeString(
      req.body.phone || req.body.mobile
    );

    const specialization = sanitizeString(
      req.body.specialization ?? doctor.specialization
    );

    const experience = Number(
      req.body.experience ?? doctor.experience ?? 0
    );

    if (!name) {
      return badRequest(res, 'Doctor name is required.');
    }

    if (!Number.isInteger(experience) || experience < 0) {
      return badRequest(
        res,
        'Experience must be a non-negative integer.'
      );
    }

    await db.query(
      `UPDATE doctors
       SET name = ?,
           specialization = ?,
           phone = ?,
           email = ?,
           experience = ?
       WHERE id = ?`,
      [
        name,
        specialization,
        phone,
        req.user.email,
        experience,
        doctor.id
      ]
    );

    await db.query(
      `UPDATE rbac_users
       SET full_name = ?,
           mobile = ?,
           gender = ?,
           dob = ?,
           blood_group = ?,
           address = ?,
           emergency_contact = ?,
           profile_photo = COALESCE(?, profile_photo)
       WHERE id = ?`,
      [
        name,
        phone,
        sanitizeString(req.body.gender),
        sanitizeString(req.body.dob),
        sanitizeString(req.body.blood_group),
        sanitizeString(req.body.address),
        sanitizeString(req.body.emergency_contact),
        sanitizeString(req.body.profile_photo),
        req.user.id
      ]
    );

    await auditLog(
      req.user.id,
      'Doctor profile updated',
      'doctors',
      doctor.id,
      req
    );

    const [rows] = await db.query(
      `SELECT ${USER_SELECT}
       FROM rbac_users
       WHERE id = ?`,
      [req.user.id]
    );

    res.json(rows[0]);

  } catch (error) {
    next(error);
  }
});

// Change Doctor Password
router.put('/profile/password', async (req, res, next) => {
  try {
    const currentPassword = req.body.current_password;
    const newPassword = req.body.new_password;

    if (
      typeof currentPassword !== 'string' ||
      !currentPassword
    ) {
      return badRequest(
        res,
        'Current password is required.'
      );
    }

    if (
      typeof newPassword !== 'string' ||
      !isStrongPassword(newPassword)
    ) {
      return badRequest(
        res,
        'New password must be at least 8 characters with uppercase, lowercase, and a number.'
      );
    }

    const [rows] = await db.query(
      `SELECT password_hash
       FROM rbac_users
       WHERE id = ?`,
      [req.user.id]
    );

    if (!rows.length) {
      return res.status(404).json({
        error: 'User account not found.'
      });
    }

    const passwordValid = await verifyPassword(
      currentPassword,
      rows[0].password_hash
    );

    if (!passwordValid) {
      return res.status(401).json({
        error: 'Current password is incorrect.'
      });
    }

    const passwordHash = await hashPassword(newPassword);

    await db.query(
      `UPDATE rbac_users
       SET password_hash = ?
       WHERE id = ?`,
      [passwordHash, req.user.id]
    );

    await auditLog(
      req.user.id,
      'Doctor password changed',
      'rbac_users',
      req.user.id,
      req
    );

    res.clearCookie('token');
    res.clearCookie('token_doctor');

    res.json({
      message: 'Password changed. Please login again.'
    });

  } catch (error) {
    next(error);
  }
});

// Today's Appointments
router.get('/appointments/today', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);

    if (!doctor) return;

    const [rows] = await db.query(
      `SELECT
         a.*,
         COALESCE(p.name, a.requester_name, 'Patient')
           AS patient_name,
         p.gender,
         p.blood_group,
         p.phone
       FROM appointments a
       LEFT JOIN patients p
         ON p.id = a.patient_id
       WHERE a.doctor_id = ?
       AND a.appt_date = CURDATE()
       ORDER BY a.appt_time`,
      [doctor.id]
    );

    res.json(rows);

  } catch (error) {
    next(error);
  }
});

// Appointment History
router.get('/appointments/history', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);

    if (!doctor) return;

    const [rows] = await db.query(
      `SELECT
         a.*,
         COALESCE(p.name, a.requester_name, 'Patient')
           AS patient_name,
         p.gender,
         p.blood_group,
         p.phone
       FROM appointments a
       LEFT JOIN patients p
         ON p.id = a.patient_id
       WHERE a.doctor_id = ?
       ORDER BY a.appt_date DESC, a.appt_time DESC`,
      [doctor.id]
    );

    res.json(rows);

  } catch (error) {
    next(error);
  }
});

// Complete Assigned Appointment
router.put('/appointments/:id/complete', async (req, res, next) => {
  try {
    const appointmentId = parseId(req.params.id);

    if (!appointmentId) {
      return badRequest(
        res,
        'A valid appointment id is required.'
      );
    }

    const doctor = await requireDoctor(req, res);

    if (!doctor) return;

    const [result] = await db.query(
      `UPDATE appointments
       SET status = 'Completed'
       WHERE id = ?
       AND doctor_id = ?
       AND status = 'Scheduled'`,
      [appointmentId, doctor.id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({
        error: 'A scheduled appointment was not found.'
      });
    }

    const [patientUsers] = await db.query(
      `SELECT ru.id
       FROM appointments a
       JOIN patients p
         ON p.id = a.patient_id
       JOIN rbac_users ru
         ON LOWER(ru.email) = LOWER(p.email)
         AND ru.role = 'Patient'
       WHERE a.id = ?
       AND a.doctor_id = ?
       LIMIT 2`,
      [appointmentId, doctor.id]
    );

    if (patientUsers.length === 1) {
      await notifyUser(
        patientUsers[0].id,
        'Appointment completed',
        'Your appointment was marked completed. You can now submit feedback.',
        'appointment'
      );
    }

    await auditLog(
      req.user.id,
      'Appointment completed',
      'appointments',
      appointmentId,
      req
    );

    res.json({
      message: 'Appointment marked completed.'
    });

  } catch (error) {
    next(error);
  }
});

// Get Assigned Patient Details
router.get('/patients/:id', async (req, res, next) => {
  try {
    const patientId = parseId(req.params.id);

    if (!patientId) {
      return badRequest(
        res,
        'A valid patient id is required.'
      );
    }

    const doctor = await requireDoctor(req, res);

    if (!doctor) return;

    const [rows] = await db.query(
      `SELECT p.*
       FROM patients p
       WHERE p.id = ?
       AND EXISTS (
         SELECT 1
         FROM appointments a
         WHERE a.patient_id = p.id
         AND a.doctor_id = ?
         AND a.status IN ('Scheduled', 'Completed')
       )`,
      [patientId, doctor.id]
    );

    if (!rows.length) {
      return res.status(403).json({
        error: 'Forbidden. This patient is not assigned to you.'
      });
    }

    res.json(rows[0]);

  } catch (error) {
    next(error);
  }
});

// Add Prescription
router.post('/prescriptions', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);

    if (!doctor) return;

    const appointmentId = parseId(
      req.body.appointment_id
    );

    const medicines = sanitizeString(
      req.body.medicines
    );

    if (!appointmentId || !medicines) {
      return badRequest(
        res,
        'appointment_id and medicines are required.'
      );
    }

    const [allowed] = await db.query(
      `SELECT id, patient_id
       FROM appointments
       WHERE id = ?
       AND doctor_id = ?
       AND status IN ('Scheduled', 'Completed')`,
      [appointmentId, doctor.id]
    );

    if (!allowed.length) {
      return res.status(403).json({
        error: 'Forbidden. Appointment is not assigned to you.'
      });
    }

    const patientId = allowed[0].patient_id;

    if (!patientId) {
      return badRequest(
        res,
        'Appointment has no linked patient.'
      );
    }

    if (
      req.body.patient_id != null &&
      String(req.body.patient_id) !== '' &&
      parseId(req.body.patient_id) !== Number(patientId)
    ) {
      return res.status(403).json({
        error: 'Patient does not belong to this appointment.'
      });
    }

    const [result] = await db.query(
      `INSERT INTO prescriptions
       (
         appointment_id,
         doctor_id,
         patient_id,
         diagnosis,
         medicines,
         instructions
       )
       SELECT
         a.id,
         a.doctor_id,
         a.patient_id,
         ?,
         ?,
         ?
       FROM appointments a
       WHERE a.id = ?
       AND a.doctor_id = ?
       AND a.patient_id = ?
       AND a.status IN ('Scheduled', 'Completed')`,
      [
        sanitizeString(req.body.diagnosis),
        medicines,
        sanitizeString(req.body.instructions),
        appointmentId,
        doctor.id,
        patientId
      ]
    );

    if (!result.affectedRows) {
      return res.status(403).json({
        error: 'Appointment is no longer available.'
      });
    }

    await auditLog(
      req.user.id,
      'Prescription added',
      'prescriptions',
      result.insertId,
      req
    );

    res.status(201).json({
      id: result.insertId
    });

  } catch (error) {
    next(error);
  }
});

// Upload Medical Report
router.post('/medical-reports', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);

    if (!doctor) return;

    const patientId = parseId(req.body.patient_id);

    const appointmentId = parseId(
      req.body.appointment_id
    );

    const title = sanitizeString(req.body.title);

    const reportUrl = sanitizeString(
      req.body.report_url
    );

    if (!patientId || !title || !reportUrl) {
      return badRequest(
        res,
        'patient_id, title, and report_url are required.'
      );
    }

    if (
      req.body.appointment_id != null &&
      String(req.body.appointment_id) !== '' &&
      !appointmentId
    ) {
      return badRequest(
        res,
        'Invalid appointment id.'
      );
    }

    // Prevent unsafe URL schemes
    try {
      const parsedUrl = new URL(reportUrl);

      if (!['https:', 'http:'].includes(parsedUrl.protocol)) {
        return badRequest(
          res,
          'Report URL must use HTTP or HTTPS.'
        );
      }

    } catch {
      return badRequest(
        res,
        'A valid report URL is required.'
      );
    }

    const [result] = await db.query(
      `INSERT INTO medical_reports
       (
         appointment_id,
         patient_id,
         doctor_id,
         title,
         report_url,
         report_type,
         uploaded_by
       )
       SELECT ?, ?, ?, ?, ?, ?, ?
       WHERE EXISTS (
         SELECT 1
         FROM appointments a
         WHERE a.patient_id = ?
         AND a.doctor_id = ?
         AND (? IS NULL OR a.id = ?)
         AND a.status IN ('Scheduled', 'Completed')
       )`,
      [
        appointmentId || null,
        patientId,
        doctor.id,
        title,
        reportUrl,
        sanitizeString(req.body.report_type),
        req.user.id,
        patientId,
        doctor.id,
        appointmentId || null,
        appointmentId || null
      ]
    );

    if (!result.affectedRows) {
      return res.status(403).json({
        error: 'Forbidden. Patient or appointment is not assigned to you.'
      });
    }

    await auditLog(
      req.user.id,
      'Medical report uploaded',
      'medical_reports',
      result.insertId,
      req
    );

    res.status(201).json({
      id: result.insertId
    });

  } catch (error) {
    next(error);
  }
});

// Doctor Salary
router.get('/salary', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);

    if (!doctor) return;

    const [salary] = await db.query(
      'SELECT * FROM salaries WHERE doctor_id = ?',
      [doctor.id]
    );

    const [history] = await db.query(
      `SELECT *
       FROM salary_history
       WHERE doctor_id = ?
       ORDER BY created_at DESC`,
      [doctor.id]
    );

    res.json({
      current: salary[0] || null,
      history
    });

  } catch (error) {
    next(error);
  }
});

// Download Salary Slip
router.get('/salary-slip', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);

    if (!doctor) return;

    const [rows] = await db.query(
      'SELECT * FROM salaries WHERE doctor_id = ?',
      [doctor.id]
    );

    const salary = rows[0] || {};

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>MediConnect Salary Slip</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            padding: 40px;
            color: #222;
          }

          .container {
            max-width: 600px;
            margin: auto;
            padding: 30px;
            border: 1px solid #ddd;
          }

          h1 {
            color: #2563eb;
          }

          hr {
            border: 0;
            border-top: 1px solid #ddd;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>MediConnect</h1>
          <h2>Doctor Salary Slip</h2>
          <hr>

          <p>
            <strong>Doctor:</strong>
            ${escapeHtml(doctor.name)}
          </p>

          <p>
            <strong>Doctor Code:</strong>
            ${escapeHtml(doctor.doctor_code)}
          </p>

          <p>
            <strong>Specialization:</strong>
            ${escapeHtml(doctor.specialization)}
          </p>

          <p>
            <strong>Net Salary:</strong>
            ${escapeHtml(salary.net_salary || 0)}
          </p>

          <hr>
          <p>Generated by MediConnect</p>
        </div>
      </body>
      </html>
    `;

    res.setHeader(
      'Content-Type',
      'text/html; charset=utf-8'
    );

    res.setHeader(
      'Content-Disposition',
      'attachment; filename="salary-slip.html"'
    );

    res.setHeader(
      'Cache-Control',
      'no-store'
    );

    res.send(html);

  } catch (error) {
    next(error);
  }
});

// Get Doctor Complaints
router.get('/complaints', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);

    if (!doctor) return;

    const [rows] = await db.query(
      `SELECT *
       FROM complaints
       WHERE doctor_id = ?
       ORDER BY updated_at DESC`,
      [doctor.id]
    );

    res.json(rows);

  } catch (error) {
    next(error);
  }
});

// Submit Complaint
router.post('/complaints', async (req, res, next) => {
  try {
    const doctor = await requireDoctor(req, res);

    if (!doctor) return;

    const title = sanitizeString(req.body.title);
    const category = sanitizeString(req.body.category);
    const description = sanitizeString(req.body.description);

    const priority =
      sanitizeString(req.body.priority) || 'Medium';

    if (!title || !category || !description) {
      return badRequest(
        res,
        'title, category, and description are required.'
      );
    }

    const [result] = await db.query(
      `INSERT INTO complaints
       (
         complaint_number,
         doctor_id,
         title,
         category,
         priority,
         description,
         attachment_url
       )
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        null,
        doctor.id,
        title,
        category,
        priority,
        description,
        sanitizeString(req.body.attachment_url)
      ]
    );

    const complaintNumber = buildCode(
      'CMP-',
      result.insertId
    );

    await db.query(
      `UPDATE complaints
       SET complaint_number = ?
       WHERE id = ?
       AND doctor_id = ?`,
      [
        complaintNumber,
        result.insertId,
        doctor.id
      ]
    );

    await db.query(
      `INSERT INTO complaint_status_history
       (
         complaint_id,
         status,
         note,
         changed_by
       )
       VALUES (?, ?, ?, ?)`,
      [
        result.insertId,
        'Pending',
        'Submitted',
        req.user.id
      ]
    );

    await auditLog(
      req.user.id,
      'Complaint submitted',
      'complaints',
      result.insertId,
      req
    );

    res.status(201).json({
      id: result.insertId,
      complaint_number: complaintNumber
    });

  } catch (error) {
    next(error);
  }
});

// Update Own Pending Complaint
router.put('/complaints/:id', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);

    if (!id) {
      return badRequest(
        res,
        'A valid complaint id is required.'
      );
    }

    const doctor = await requireDoctor(req, res);

    if (!doctor) return;

    const title = sanitizeString(req.body.title);
    const category = sanitizeString(req.body.category);
    const description = sanitizeString(req.body.description);

    const priority =
      sanitizeString(req.body.priority) || 'Medium';

    if (!title || !category || !description) {
      return badRequest(
        res,
        'title, category, and description are required.'
      );
    }

    const [rows] = await db.query(
      `SELECT status
       FROM complaints
       WHERE id = ?
       AND doctor_id = ?`,
      [id, doctor.id]
    );

    if (!rows.length) {
      return res.status(404).json({
        error: 'Complaint not found.'
      });
    }

    if (rows[0].status !== 'Pending') {
      return res.status(403).json({
        error: 'Only Pending complaints can be edited.'
      });
    }

    const [result] = await db.query(
      `UPDATE complaints
       SET title = ?,
           category = ?,
           priority = ?,
           description = ?,
           attachment_url = ?
       WHERE id = ?
       AND doctor_id = ?
       AND status = 'Pending'`,
      [
        title,
        category,
        priority,
        description,
        sanitizeString(req.body.attachment_url),
        id,
        doctor.id
      ]
    );

    if (!result.affectedRows) {
      return res.status(409).json({
        error: 'Complaint could not be updated.'
      });
    }

    await auditLog(
      req.user.id,
      'Complaint updated',
      'complaints',
      id,
      req
    );

    res.json({
      message: 'Complaint updated.'
    });

  } catch (error) {
    next(error);
  }
});

// Doctor Notifications
router.get('/notifications', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT *
       FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id]
    );

    res.json(rows);

  } catch (error) {
    next(error);
  }
});

// Doctor Activity History
router.get('/history', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT
         id,
         action,
         entity_type,
         entity_id,
         created_at
       FROM audit_logs
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 200`,
      [req.user.id]
    );

    res.json(rows);

  } catch (error) {
    next(error);
  }
});

module.exports = router;