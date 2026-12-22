const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const db = require('./config/db');
const { authenticate, authorize } = require('./middleware/authMiddleware');

dotenv.config();

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error(`Origin ${origin} is not allowed by CORS.`));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    credentials: true,
  })
);

app.use(helmet());
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10000,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    },
  })
);
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/profile', require('./routes/profile'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/doctor', require('./routes/doctor'));
app.use('/api/patient', require('./routes/patient'));
app.use('/api/staff', require('./routes/staff'));

function auditLegacyMutation(req, res, next) {
  res.on('finish', () => {
    if (req.method === 'GET' || res.statusCode < 200 || res.statusCode >= 300 || !req.user) return;
    db.query(
      'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, metadata, ip_address) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.id, `${req.method} ${req.baseUrl}`, req.baseUrl.slice(5), Number.parseInt(req.params.id, 10) || null, JSON.stringify({ status: res.statusCode }), req.ip]
    ).catch((error) => console.error('Audit log write failed:', error.message));
  });
  next();
}

const authUser = [authenticate];
app.use('/api/patients', authUser, auditLegacyMutation, require('./routes/patients'));
app.use('/api/doctors', authUser, auditLegacyMutation, require('./routes/doctors'));
app.use('/api/appointments', authUser, auditLegacyMutation, require('./routes/appointments'));
app.use('/api/departments', authUser, auditLegacyMutation, require('./routes/departments'));
app.use('/api/billing', authUser, auditLegacyMutation, require('./routes/billing'));

app.get('/', (req, res) => {
  res.json({
    message: 'Hospital Management API is running.',
    port: Number(process.env.PORT || 5000),
  });
});

app.get('/api/health', async (req, res, next) => {
  try {
    await db.query('SELECT 1 AS ok');
    res.json({
      status: 'ok',
      database: process.env.DB_NAME || 'hospital_db',
      port: Number(process.env.PORT || 5000),
    });
  } catch (error) {
    next(error);
  }
});

app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.originalUrl} not found` });
});

app.use((err, req, res, next) => {
  if (err.message.includes('not allowed by CORS')) {
    return res.status(403).json({ error: err.message });
  }

  console.error('Server error:', err);
  return res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

module.exports = app;
