const db = require('../config/db');
const {
  badRequest,
  buildRecordCode,
  handleDatabaseError,
  parseId,
  sanitizeString,
} = require('../utils/controllerHelpers');

function buildDepartmentPayload(body) {
  const payload = {
    name: sanitizeString(body.name),
    description: sanitizeString(body.description),
    head_name: sanitizeString(body.head_name),
    phone: sanitizeString(body.phone),
  };

  if (!payload.name) {
    return { error: 'Department name is required.' };
  }

  return { payload };
}

exports.getAllDepartments = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT dep.id, dep.department_code, dep.incharge_id, dep.name, dep.description, dep.head_name, dep.phone, dep.created_at,
              COUNT(d.id) AS doctor_count
       FROM departments dep
       LEFT JOIN doctors d ON d.department_id = dep.id
       GROUP BY dep.id, dep.department_code, dep.incharge_id, dep.name, dep.description, dep.head_name, dep.phone, dep.created_at
       ORDER BY dep.name`
    );
    return res.json(rows);
  } catch (error) {
    return handleDatabaseError(res, error);
  }
};

exports.getDepartment = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return badRequest(res, 'A valid department id is required.');
  }

  try {
    const [rows] = await db.query(
      `SELECT dep.id, dep.department_code, dep.incharge_id, dep.name, dep.description, dep.head_name, dep.phone, dep.created_at,
              COUNT(d.id) AS doctor_count
       FROM departments dep
       LEFT JOIN doctors d ON d.department_id = dep.id
       WHERE dep.id = ?
       GROUP BY dep.id, dep.department_code, dep.incharge_id, dep.name, dep.description, dep.head_name, dep.phone, dep.created_at`,
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Department not found' });
    }

    return res.json(rows[0]);
  } catch (error) {
    return handleDatabaseError(res, error);
  }
};

exports.createDepartment = async (req, res) => {
  const { error, payload } = buildDepartmentPayload(req.body);
  if (error) {
    return badRequest(res, error);
  }

  try {
    const [result] = await db.query(
      'INSERT INTO departments (department_code, incharge_id, name, description, head_name, phone) VALUES (?,?,?,?,?,?)',
      [null, null, payload.name, payload.description, payload.head_name, payload.phone]
    );

    await db.query('UPDATE departments SET department_code = ?, incharge_id = ? WHERE id = ?', [
      buildRecordCode('DEP-', result.insertId),
      buildRecordCode('INC-', result.insertId),
      result.insertId,
    ]);

    const [rows] = await db.query(
      `SELECT id, department_code, incharge_id, name, description, head_name, phone, created_at
       FROM departments
       WHERE id = ?`,
      [result.insertId]
    );

    return res.status(201).json(rows[0]);
  } catch (dbError) {
    return handleDatabaseError(res, dbError);
  }
};

exports.updateDepartment = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return badRequest(res, 'A valid department id is required.');
  }

  const { error, payload } = buildDepartmentPayload(req.body);
  if (error) {
    return badRequest(res, error);
  }

  try {
    const [result] = await db.query(
      'UPDATE departments SET name = ?, description = ?, head_name = ?, phone = ? WHERE id = ?',
      [payload.name, payload.description, payload.head_name, payload.phone, id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Department not found' });
    }

    const [rows] = await db.query(
      `SELECT dep.id, dep.department_code, dep.incharge_id, dep.name, dep.description, dep.head_name, dep.phone, dep.created_at,
              COUNT(d.id) AS doctor_count
       FROM departments dep
       LEFT JOIN doctors d ON d.department_id = dep.id
       WHERE dep.id = ?
       GROUP BY dep.id, dep.department_code, dep.incharge_id, dep.name, dep.description, dep.head_name, dep.phone, dep.created_at`,
      [id]
    );

    return res.json(rows[0]);
  } catch (dbError) {
    return handleDatabaseError(res, dbError);
  }
};

exports.deleteDepartment = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return badRequest(res, 'A valid department id is required.');
  }

  try {
    const [result] = await db.query('DELETE FROM departments WHERE id = ?', [id]);

    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Department not found' });
    }

    return res.json({ message: 'Department deleted' });
  } catch (error) {
    return handleDatabaseError(res, error);
  }
};
