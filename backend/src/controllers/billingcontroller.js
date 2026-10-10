const db = require('../config/db');
const {
  badRequest,
  buildRecordCode,
  handleDatabaseError,
  isValidDate,
  parseId,
  parseOptionalId,
  sanitizeString,
} = require('../utils/controllerHelpers');

const BILLING_STATUSES = new Set(['Pending', 'Paid', 'Cancelled']);

function buildBillPayload(body) {
  const patientId = parseId(body.patient_id);
  const appointmentId = parseOptionalId(body.appointment_id);
  const amount = Number.parseFloat(body.amount);
  const status = sanitizeString(body.status) || 'Pending';
  const paymentDate = sanitizeString(body.payment_date);

  if (!patientId || Number.isNaN(amount)) {
    return { error: 'patient_id and amount are required.' };
  }

  if (body.appointment_id !== undefined && body.appointment_id !== '' && appointmentId === null) {
    return { error: 'appointment_id must be a positive integer.' };
  }

  if (amount < 0) {
    return { error: 'amount cannot be negative.' };
  }

  if (paymentDate && !isValidDate(paymentDate)) {
    return { error: 'payment_date must be a valid date in YYYY-MM-DD format.' };
  }

  if (!BILLING_STATUSES.has(status)) {
    return { error: 'status must be Pending, Paid, or Cancelled.' };
  }

  return {
    payload: {
      patient_id: patientId,
      appointment_id: appointmentId,
      description: sanitizeString(body.description),
      amount,
      status,
      payment_date: paymentDate,
    },
  };
}

exports.getAllBills = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT b.id, b.transaction_id, b.patient_id, b.appointment_id, b.description, b.amount, b.status, b.payment_date, b.created_at,
              p.name AS patient_name, a.appt_date, a.appt_time, d.name AS doctor_name
       FROM billing b
       JOIN patients p ON b.patient_id = p.id
       LEFT JOIN appointments a ON b.appointment_id = a.id
       LEFT JOIN doctors d ON a.doctor_id = d.id
       ORDER BY b.id DESC`
    );
    return res.json(rows);
  } catch (error) {
    return handleDatabaseError(res, error);
  }
};

exports.getBill = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return badRequest(res, 'A valid bill id is required.');
  }

  try {
    const [rows] = await db.query(
      `SELECT b.id, b.transaction_id, b.patient_id, b.appointment_id, b.description, b.amount, b.status, b.payment_date, b.created_at,
              p.name AS patient_name, a.appt_date, a.appt_time, d.name AS doctor_name
       FROM billing b
       JOIN patients p ON b.patient_id = p.id
       LEFT JOIN appointments a ON b.appointment_id = a.id
       LEFT JOIN doctors d ON a.doctor_id = d.id
       WHERE b.id = ?`,
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Bill not found' });
    }

    return res.json(rows[0]);
  } catch (error) {
    return handleDatabaseError(res, error);
  }
};

exports.createBill = async (req, res) => {
  const { error, payload } = buildBillPayload(req.body);
  if (error) {
    return badRequest(res, error);
  }

  try {
    const [result] = await db.query(
      'INSERT INTO billing (transaction_id, patient_id, appointment_id, description, amount, status, payment_date) VALUES (?,?,?,?,?,?,?)',
      [
        null,
        payload.patient_id,
        payload.appointment_id,
        payload.description,
        payload.amount,
        payload.status,
        payload.payment_date,
      ]
    );

    await db.query('UPDATE billing SET transaction_id = ? WHERE id = ?', [
      buildRecordCode('TXN-', result.insertId, 6),
      result.insertId,
    ]);

    const [rows] = await db.query(
      `SELECT b.id, b.transaction_id, b.patient_id, b.appointment_id, b.description, b.amount, b.status, b.payment_date, b.created_at,
              p.name AS patient_name, a.appt_date, a.appt_time, d.name AS doctor_name
       FROM billing b
       JOIN patients p ON b.patient_id = p.id
       LEFT JOIN appointments a ON b.appointment_id = a.id
       LEFT JOIN doctors d ON a.doctor_id = d.id
       WHERE b.id = ?`,
      [result.insertId]
    );

    return res.status(201).json(rows[0]);
  } catch (dbError) {
    return handleDatabaseError(res, dbError);
  }
};

exports.updateBill = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return badRequest(res, 'A valid bill id is required.');
  }

  const { error, payload } = buildBillPayload(req.body);
  if (error) {
    return badRequest(res, error);
  }

  try {
    const [result] = await db.query(
      'UPDATE billing SET patient_id = ?, appointment_id = ?, description = ?, amount = ?, status = ?, payment_date = ? WHERE id = ?',
      [
        payload.patient_id,
        payload.appointment_id,
        payload.description,
        payload.amount,
        payload.status,
        payload.payment_date,
        id,
      ]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Bill not found' });
    }

    const [rows] = await db.query(
      `SELECT b.id, b.transaction_id, b.patient_id, b.appointment_id, b.description, b.amount, b.status, b.payment_date, b.created_at,
              p.name AS patient_name, a.appt_date, a.appt_time, d.name AS doctor_name
       FROM billing b
       JOIN patients p ON b.patient_id = p.id
       LEFT JOIN appointments a ON b.appointment_id = a.id
       LEFT JOIN doctors d ON a.doctor_id = d.id
       WHERE b.id = ?`,
      [id]
    );

    return res.json(rows[0]);
  } catch (dbError) {
    return handleDatabaseError(res, dbError);
  }
};

exports.deleteBill = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return badRequest(res, 'A valid bill id is required.');
  }

  try {
    const [result] = await db.query('DELETE FROM billing WHERE id = ?', [id]);

    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Bill not found' });
    }

    return res.json({ message: 'Bill deleted' });
  } catch (error) {
    return handleDatabaseError(res, error);
  }
};
