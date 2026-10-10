function sanitizeString(value) {
  if (value === undefined || value === null) {
    return null;
  }

  const normalized = String(value).trim();
  return normalized === '' ? null : normalized;
}

function parseId(value) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function parseOptionalId(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  return parseId(value);
}

function parseOptionalNumber(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isValidDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function buildRecordCode(prefix, id, padLength = 4) {
  return `${prefix}${String(id).padStart(padLength, '0')}`;
}

function badRequest(res, message) {
  return res.status(400).json({ error: message });
}

function handleDatabaseError(res, error) {
  console.error(error);

  if (error.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'A record with the same unique value already exists.' });
  }

  if (error.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(400).json({ error: 'A related record was not found. Check the selected patient, doctor, or department.' });
  }

  return res.status(500).json({ error: 'Database request failed.' });
}

module.exports = {
  badRequest,
  buildRecordCode,
  handleDatabaseError,
  isValidDate,
  parseId,
  parseOptionalId,
  parseOptionalNumber,
  sanitizeString,
};
