const db = require('../config/db');
const {
  badRequest,
  buildRecordCode,
  handleDatabaseError,
  parseId,
  parseOptionalId,
  parseOptionalNumber,
  sanitizeString,
} = require('../utils/controllerHelpers');

const DOCTOR_STATUSES = new Set(['active', 'inactive']);

function buildDoctorPayload(body) {
  const departmentId = parseOptionalId(body.department_id);
  const experience = parseOptionalNumber(body.experience);

  if (body.department_id !== undefined && body.department_id !== '' && departmentId === null) {
    return { error: 'department_id must be a positive integer.' };
  }

  if (body.experience !== undefined && body.experience !== '' && experience === null) {
    return { error: 'experience must be a valid number.' };
  }

  const payload = {
    name: sanitizeString(body.name),
    specialization: sanitizeString(body.specialization),
    department_id: departmentId,
    phone: sanitizeString(body.phone),
    email: sanitizeString(body.email),
    experience,
    status: sanitizeString(body.status) || 'active',
  };

  if (!payload.name || !payload.specialization) {
    return { error: 'Name and specialization are required.' };
  }

  if (!DOCTOR_STATUSES.has(payload.status)) {
    return { error: 'status must be active or inactive.' };
  }

  return { payload };
}

exports.getAllDoctors = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT d.id, d.doctor_code, d.name, d.specialization, d.department_id, d.phone, d.email, d.experience, d.status, d.created_at,
              dep.name AS department_name
       FROM doctors d
       LEFT JOIN departments dep ON d.department_id = dep.id
       ORDER BY d.id DESC`
    );
    return res.json(rows);
  } catch (error) {
    return handleDatabaseError(res, error);
  }
};

exports.getDoctor = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return badRequest(res, 'A valid doctor id is required.');
  }

  try {
    const [rows] = await db.query(
      `SELECT d.id, d.doctor_code, d.name, d.specialization, d.department_id, d.phone, d.email, d.experience, d.status, d.created_at,
              dep.name AS department_name
       FROM doctors d
       LEFT JOIN departments dep ON d.department_id = dep.id
       WHERE d.id = ?`,
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Doctor not found' });
    }

    return res.json(rows[0]);
  } catch (error) {
    return handleDatabaseError(res, error);
  }
};

exports.createDoctor = async (req, res) => {
  const { error, payload } = buildDoctorPayload(req.body);
  if (error) {
    return badRequest(res, error);
  }

  try {
    const [result] = await db.query(
      'INSERT INTO doctors (doctor_code, name, specialization, department_id, phone, email, experience, status) VALUES (?,?,?,?,?,?,?,?)',
      [
        null,
        payload.name,
        payload.specialization,
        payload.department_id,
        payload.phone,
        payload.email,
        payload.experience,
        payload.status,
      ]
    );

    await db.query('UPDATE doctors SET doctor_code = ? WHERE id = ?', [
      buildRecordCode('DOC-', result.insertId),
      result.insertId,
    ]);

    const [rows] = await db.query(
      `SELECT d.id, d.doctor_code, d.name, d.specialization, d.department_id, d.phone, d.email, d.experience, d.status, d.created_at,
              dep.name AS department_name
       FROM doctors d
       LEFT JOIN departments dep ON d.department_id = dep.id
       WHERE d.id = ?`,
      [result.insertId]
    );

    return res.status(201).json(rows[0]);
  } catch (dbError) {
    return handleDatabaseError(res, dbError);
  }
};

exports.updateDoctor = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return badRequest(res, 'A valid doctor id is required.');
  }

  const { error, payload } = buildDoctorPayload(req.body);
  if (error) {
    return badRequest(res, error);
  }

  try {
    const [result] = await db.query(
      'UPDATE doctors SET name = ?, specialization = ?, department_id = ?, phone = ?, email = ?, experience = ?, status = ? WHERE id = ?',
      [
        payload.name,
        payload.specialization,
        payload.department_id,
        payload.phone,
        payload.email,
        payload.experience,
        payload.status,
        id,
      ]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Doctor not found' });
    }

    const [rows] = await db.query(
      `SELECT d.id, d.doctor_code, d.name, d.specialization, d.department_id, d.phone, d.email, d.experience, d.status, d.created_at,
              dep.name AS department_name
       FROM doctors d
       LEFT JOIN departments dep ON d.department_id = dep.id
       WHERE d.id = ?`,
      [id]
    );

    return res.json(rows[0]);
  } catch (dbError) {
    return handleDatabaseError(res, dbError);
  }
};

exports.deleteDoctor = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return badRequest(res, 'A valid doctor id is required.');
  }

  try {
    const [result] = await db.query('DELETE FROM doctors WHERE id = ?', [id]);

    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Doctor not found' });
    }

    return res.json({ message: 'Doctor deleted' });
  } catch (error) {
    return handleDatabaseError(res, error);
  }
};
