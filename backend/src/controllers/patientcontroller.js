const db = require('../config/db');
const {
  badRequest,
  handleDatabaseError,
  isValidDate,
  parseId,
  sanitizeString,
} = require('../utils/controllerHelpers');

const GENDERS = new Set(['Male', 'Female', 'Other']);

function buildPatientPayload(body) {
  const payload = {
    name: sanitizeString(body.name),
    dob: sanitizeString(body.dob),
    gender: sanitizeString(body.gender),
    blood_group: sanitizeString(body.blood_group),
    phone: sanitizeString(body.phone),
    email: sanitizeString(body.email),
    address: sanitizeString(body.address),
  };

  if (!payload.name) {
    return { error: 'Name is required.' };
  }

  if (payload.dob && !isValidDate(payload.dob)) {
    return { error: 'dob must be a valid date in YYYY-MM-DD format.' };
  }

  if (payload.gender && !GENDERS.has(payload.gender)) {
    return { error: 'gender must be Male, Female, or Other.' };
  }


  return { payload };
}

exports.getAllPatients = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT id, name, dob, gender, blood_group, phone, email, address, created_at
       FROM patients
       ORDER BY id DESC`
    );
    res.json(rows);
  } catch (error) {
    handleDatabaseError(res, error);
  }
};

exports.getPatient = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return badRequest(res, 'A valid patient id is required.');
  }

  try {
    const [rows] = await db.query(
      `SELECT id, name, dob, gender, blood_group, phone, email, address, created_at
       FROM patients
       WHERE id = ?`,
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    return res.json(rows[0]);
  } catch (error) {
    return handleDatabaseError(res, error);
  }
};

exports.createPatient = async (req, res) => {
  const { error, payload } = buildPatientPayload(req.body);
  if (error) {
    return badRequest(res, error);
  }

  try {
    const [result] = await db.query(
      'INSERT INTO patients (name, dob, gender, blood_group, phone, email, address) VALUES (?,?,?,?,?,?,?)',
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
      `SELECT id, name, dob, gender, blood_group, phone, email, address, created_at
       FROM patients
       WHERE id = ?`,
      [result.insertId]
    );

    return res.status(201).json(rows[0]);
  } catch (dbError) {
    return handleDatabaseError(res, dbError);
  }
};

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
    const [result] = await db.query(
      'UPDATE patients SET name = ?, dob = ?, gender = ?, blood_group = ?, phone = ?, email = ?, address = ? WHERE id = ?',
      [
        payload.name,
        payload.dob,
        payload.gender,
        payload.blood_group,
        payload.phone,
        payload.email,
        payload.address,
        id,
      ]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    const [rows] = await db.query(
      `SELECT id, name, dob, gender, blood_group, phone, email, address, created_at
       FROM patients
       WHERE id = ?`,
      [id]
    );

    return res.json(rows[0]);
  } catch (dbError) {
    return handleDatabaseError(res, dbError);
  }
};

exports.deletePatient = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return badRequest(res, 'A valid patient id is required.');
  }

  try {
    const [result] = await db.query('DELETE FROM patients WHERE id = ?', [id]);

    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    return res.json({ message: 'Patient deleted' });
  } catch (error) {
    return handleDatabaseError(res, error);
  }
};
