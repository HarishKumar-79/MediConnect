const db = require('../config/db');

const {
  badRequest,
  handleDatabaseError,
  isValidDate,
  parseId,
  sanitizeString,
} = require('../utils/controllerHelpers');

const GENDERS = new Set(['Male', 'Female', 'Other']);

const BLOOD_GROUPS = new Set([
  'A+', 'A-', 'B+', 'B-',
  'AB+', 'AB-', 'O+', 'O-',
]);

const PATIENT_FIELDS = `
  id, name, dob, gender, blood_group,
  phone, email, address, created_at
`;

function buildPatientPayload(body) {
  const payload = {
    name: sanitizeString(body.name),
    dob: sanitizeString(body.dob) || null,
    gender: sanitizeString(body.gender) || null,
    blood_group: sanitizeString(body.blood_group) || null,
    phone: sanitizeString(body.phone) || null,
    email: (sanitizeString(body.email) || '').trim().toLowerCase() || null,
    address: sanitizeString(body.address) || null,
  };

  if (!payload.name) {
    return { error: 'Name is required.' };
  }

  if (payload.name.length > 120) {
    return { error: 'Name is too long.' };
  }

  if (
    payload.email &&
    (
      payload.email.length > 150 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)
    )
  ) {
    return { error: 'Enter a valid email address.' };
  }

  if (
    payload.dob &&
    (
      !isValidDate(payload.dob) ||
      payload.dob > new Date().toISOString().slice(0, 10)
    )
  ) {
    return { error: 'Invalid date of birth.' };
  }

  if (payload.gender && !GENDERS.has(payload.gender)) {
    return { error: 'Gender must be Male, Female, or Other.' };
  }

  if (
    payload.blood_group &&
    !BLOOD_GROUPS.has(payload.blood_group)
  ) {
    return { error: 'Invalid blood group.' };
  }

  return { payload };
}

function handlePatientError(res, error) {
  if (error.code === 'ER_DUP_ENTRY' || error.errno === 1062) {
    return res.status(409).json({
      error: 'A patient with this email already exists.',
    });
  }

  if (
    error.code === 'ER_ROW_IS_REFERENCED_2' ||
    error.errno === 1451
  ) {
    return res.status(409).json({
      error: 'Patient cannot be deleted because related records exist.',
    });
  }

  return handleDatabaseError(res, error);
}


// GET ALL PATIENTS

exports.getAllPatients = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT ${PATIENT_FIELDS}
       FROM patients
       ORDER BY id DESC`
    );

    return res.json(rows);

  } catch (error) {
    return handlePatientError(res, error);
  }
};


// GET SINGLE PATIENT

exports.getPatient = async (req, res) => {
  const id = parseId(req.params.id);

  if (!id) {
    return badRequest(res, 'A valid patient id is required.');
  }

  try {
    const [rows] = await db.query(
      `SELECT ${PATIENT_FIELDS}
       FROM patients
       WHERE id = ?`,
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({
        error: 'Patient not found.',
      });
    }

    return res.json(rows[0]);

  } catch (error) {
    return handlePatientError(res, error);
  }
};


// CREATE PATIENT

exports.createPatient = async (req, res) => {
  const { error, payload } = buildPatientPayload(req.body);

  if (error) {
    return badRequest(res, error);
  }

  try {
    if (payload.email) {
      const [existingPatients] = await db.query(
        'SELECT id FROM patients WHERE email = ?',
        [payload.email]
      );

      if (existingPatients.length) {
        return res.status(409).json({
          error: 'A patient with this email already exists.',
        });
      }

      const [existingUsers] = await db.query(
        'SELECT id FROM rbac_users WHERE email = ?',
        [payload.email]
      );

      if (existingUsers.length) {
        return res.status(409).json({
          error: 'This email is already associated with a user account.',
        });
      }
    }

    const [result] = await db.query(
      `INSERT INTO patients
       (name, dob, gender, blood_group, phone, email, address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        payload.name,
        payload.dob,
        payload.gender,
        payload.blood_group,
        payload.phone,
        payload.email,
        payload.address,
      ]
    );

    const [rows] = await db.query(
      `SELECT ${PATIENT_FIELDS}
       FROM patients
       WHERE id = ?`,
      [result.insertId]
    );

    return res.status(201).json(rows[0]);

  } catch (error) {
    return handlePatientError(res, error);
  }
};


// UPDATE PATIENT

exports.updatePatient = async (req, res) => {
  const id = parseId(req.params.id);

  if (!id) {
    return badRequest(res, 'A valid patient id is required.');
  }

  const { error, payload } = buildPatientPayload(req.body);

  if (error) {
    return badRequest(res, error);
  }

  try {
    const [patients] = await db.query(
      'SELECT id, email FROM patients WHERE id = ?',
      [id]
    );

    if (!patients.length) {
      return res.status(404).json({
        error: 'Patient not found.',
      });
    }

    const currentEmail =
      (patients[0].email || '').trim().toLowerCase() || null;

    // Prevent unsafe changes to patient email.
    if (currentEmail !== payload.email) {
      return res.status(400).json({
        error: 'Patient email cannot be changed through this form.',
      });
    }

    await db.query(
      `UPDATE patients
       SET name = ?,
           dob = ?,
           gender = ?,
           blood_group = ?,
           phone = ?,
           address = ?
       WHERE id = ?`,
      [
        payload.name,
        payload.dob,
        payload.gender,
        payload.blood_group,
        payload.phone,
        payload.address,
        id,
      ]
    );

    const [rows] = await db.query(
      `SELECT ${PATIENT_FIELDS}
       FROM patients
       WHERE id = ?`,
      [id]
    );

    return res.json(rows[0]);

  } catch (error) {
    return handlePatientError(res, error);
  }
};


// DELETE PATIENT

exports.deletePatient = async (req, res) => {
  const id = parseId(req.params.id);

  if (!id) {
    return badRequest(res, 'A valid patient id is required.');
  }

  try {
    const [patients] = await db.query(
      'SELECT id, email FROM patients WHERE id = ?',
      [id]
    );

    if (!patients.length) {
      return res.status(404).json({
        error: 'Patient not found.',
      });
    }

    // Prevent deletion of patients with login accounts.
    if (patients[0].email) {
      const [users] = await db.query(
        `SELECT id FROM rbac_users
         WHERE role = 'Patient' AND email = ?`,
        [patients[0].email]
      );

      if (users.length) {
        return res.status(409).json({
          error: 'Cannot delete a patient with a registered account.',
        });
      }
    }

    // Check related hospital records.
    const [records] = await db.query(
      `SELECT
        (SELECT COUNT(*) FROM appointments WHERE patient_id = ?)
        + (SELECT COUNT(*) FROM billing WHERE patient_id = ?)
        + (SELECT COUNT(*) FROM prescriptions WHERE patient_id = ?)
        + (SELECT COUNT(*) FROM feedback WHERE patient_id = ?)
        + (SELECT COUNT(*) FROM medical_reports WHERE patient_id = ?)
        AS total`,
      [id, id, id, id, id]
    );

    if (Number(records[0].total) > 0) {
      return res.status(409).json({
        error: 'Cannot delete a patient with existing hospital records.',
      });
    }

    const [result] = await db.query(
      `DELETE FROM patients
       WHERE id = ?
       AND NOT EXISTS (
         SELECT 1 FROM rbac_users
         WHERE role = 'Patient'
         AND email = patients.email
       )
       AND NOT EXISTS (
         SELECT 1 FROM appointments WHERE patient_id = patients.id
       )
       AND NOT EXISTS (
         SELECT 1 FROM billing WHERE patient_id = patients.id
       )
       AND NOT EXISTS (
         SELECT 1 FROM prescriptions WHERE patient_id = patients.id
       )
       AND NOT EXISTS (
         SELECT 1 FROM feedback WHERE patient_id = patients.id
       )
       AND NOT EXISTS (
         SELECT 1 FROM medical_reports WHERE patient_id = patients.id
       )`,
      [id]
    );

    if (!result.affectedRows) {
      return res.status(409).json({
        error: 'Patient could not be safely deleted.',
      });
    }

    return res.json({
      message: 'Patient deleted successfully.',
    });

  } catch (error) {
    return handlePatientError(res, error);
  }
};