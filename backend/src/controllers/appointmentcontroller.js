const db = require('../config/db');
const {
  badRequest,
  handleDatabaseError,
  isValidDate,
  parseId,
  sanitizeString,
} = require('../utils/controllerHelpers');

const APPOINTMENT_STATUSES = new Set(['Requested', 'Scheduled', 'Completed', 'Cancelled']);

function buildAppointmentPayload(body) {
  const patientId = parseId(body.patient_id);
  const doctorId = parseId(body.doctor_id);
  const apptDate = sanitizeString(body.appt_date);
  const apptTime = sanitizeString(body.appt_time);
  const status = sanitizeString(body.status) || 'Scheduled';

  if (!patientId || !doctorId || !apptDate || !apptTime) {
    return { error: 'patient_id, doctor_id, appt_date, and appt_time are required.' };
  }

  if (!isValidDate(apptDate)) {
    return { error: 'appt_date must be a valid date in YYYY-MM-DD format.' };
  }

  if (!APPOINTMENT_STATUSES.has(status)) {
    return { error: 'status must be Scheduled, Completed, or Cancelled.' };
  }

  return {
    payload: {
      patient_id: patientId,
      doctor_id: doctorId,
      appt_date: apptDate,
      appt_time: apptTime,
      reason: sanitizeString(body.reason),
      status,
      notes: sanitizeString(body.notes),
    },
  };
}

exports.getAllAppointments = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT a.id, a.patient_id, a.doctor_id, a.appt_date, a.appt_time, a.reason, a.status, a.notes, a.created_at,
              p.name AS patient_name, d.name AS doctor_name, d.specialization
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       LEFT JOIN doctors d ON a.doctor_id = d.id
       ORDER BY a.appt_date DESC, a.appt_time DESC, a.id DESC`
    );
    return res.json(rows);
  } catch (error) {
    return handleDatabaseError(res, error);
  }
};

exports.getAppointment = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return badRequest(res, 'A valid appointment id is required.');
  }

  try {
    const [rows] = await db.query(
      `SELECT a.id, a.patient_id, a.doctor_id, a.appt_date, a.appt_time, a.reason, a.status, a.notes, a.created_at,
              p.name AS patient_name, d.name AS doctor_name, d.specialization
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       LEFT JOIN doctors d ON a.doctor_id = d.id
       WHERE a.id = ?`,
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    return res.json(rows[0]);
  } catch (error) {
    return handleDatabaseError(res, error);
  }
};

exports.createAppointment = async (req, res) => {
  const { error, payload } = buildAppointmentPayload(req.body);
  if (error) {
    return badRequest(res, error);
  }

  try {
    const [result] = await db.query(
      'INSERT INTO appointments (patient_id, doctor_id, appt_date, appt_time, reason, status, notes) VALUES (?,?,?,?,?,?,?)',
      [
        payload.patient_id,
        payload.doctor_id,
        payload.appt_date,
        payload.appt_time,
        payload.reason,
        payload.status,
        payload.notes,
      ]
    );

    const [rows] = await db.query(
      `SELECT a.id, a.patient_id, a.doctor_id, a.appt_date, a.appt_time, a.reason, a.status, a.notes, a.created_at,
              p.name AS patient_name, d.name AS doctor_name, d.specialization
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       LEFT JOIN doctors d ON a.doctor_id = d.id
       WHERE a.id = ?`,
      [result.insertId]
    );

    return res.status(201).json(rows[0]);
  } catch (dbError) {
    return handleDatabaseError(res, dbError);
  }
};

exports.updateAppointment = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return badRequest(res, 'A valid appointment id is required.');
  }

  const { error, payload } = buildAppointmentPayload(req.body);
  if (error) {
    return badRequest(res, error);
  }

  try {
    const [result] = await db.query(
      'UPDATE appointments SET patient_id = ?, doctor_id = ?, appt_date = ?, appt_time = ?, reason = ?, status = ?, notes = ? WHERE id = ?',
      [
        payload.patient_id,
        payload.doctor_id,
        payload.appt_date,
        payload.appt_time,
        payload.reason,
        payload.status,
        payload.notes,
        id,
      ]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    const [rows] = await db.query(
      `SELECT a.id, a.patient_id, a.doctor_id, a.appt_date, a.appt_time, a.reason, a.status, a.notes, a.created_at,
              p.name AS patient_name, d.name AS doctor_name, d.specialization
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       LEFT JOIN doctors d ON a.doctor_id = d.id
       WHERE a.id = ?`,
      [id]
    );

    return res.json(rows[0]);
  } catch (dbError) {
    return handleDatabaseError(res, dbError);
  }
};

exports.deleteAppointment = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return badRequest(res, 'A valid appointment id is required.');
  }

  try {
    const [result] = await db.query('DELETE FROM appointments WHERE id = ?', [id]);

    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    return res.json({ message: 'Appointment deleted' });
  } catch (error) {
    return handleDatabaseError(res, error);
  }
};
