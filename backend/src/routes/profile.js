const express = require('express');
const multer = require('multer');
const sharp = require('sharp');
const db = require('../config/db');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

// ==========================================
// PROFILE PHOTO CONFIGURATION
// ==========================================

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    parts: 2,
  },

  fileFilter: (req, file, callback) => {
    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
    ];

    if (!allowedTypes.includes(file.mimetype)) {
      return callback(new Error('Unsupported image format.'));
    }

    callback(null, true);
  },
});

// ==========================================
// GET PROFILE PHOTO
// ==========================================

router.get('/photo', async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT profile_photo_data, profile_photo_mime
       FROM rbac_users
       WHERE id = ?`,
      [req.user.id]
    );

    if (!rows.length || !rows[0].profile_photo_data) {
      return res.status(404).json({
        error: 'No profile photo found.',
      });
    }

    res.set('Cache-Control', 'private, no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Content-Type', 'image/jpeg');

    return res.send(rows[0].profile_photo_data);

  } catch (error) {
    next(error);
  }
});

// ==========================================
// UPLOAD PROFILE PHOTO
// ==========================================

router.post('/photo', (req, res, next) => {
  upload.single('photo')(req, res, async (uploadError) => {

    if (uploadError) {
      return res.status(400).json({
        error: uploadError.code === 'LIMIT_FILE_SIZE'
          ? 'Photo must be smaller than 5 MB.'
          : 'Upload a valid JPEG, PNG or WebP image.',
      });
    }

    if (!req.file) {
      return res.status(400).json({
        error: 'Please select a photo.',
      });
    }

    let image;

    try {
      const processor = sharp(req.file.buffer, {
        limitInputPixels: 20000000,
      });

      const metadata = await processor.metadata();

      if (!['jpeg', 'png', 'webp'].includes(metadata.format)) {
        return res.status(400).json({
          error: 'Invalid image format.',
        });
      }

      image = await processor
        .rotate()
        .resize(400, 400, {
          fit: 'cover',
          position: 'centre',
        })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: 80 })
        .toBuffer();

    } catch (error) {
      return res.status(400).json({
        error: 'Invalid or damaged image.',
      });
    }

    if (image.length > 500 * 1024) {
      return res.status(400).json({
        error: 'Processed photo exceeds 500 KB.',
      });
    }

    try {
      await db.query(
        `UPDATE rbac_users
         SET profile_photo_data = ?,
             profile_photo_mime = ?
         WHERE id = ?`,
        [image, 'image/jpeg', req.user.id]
      );

      return res.json({
        message: 'Profile photo updated successfully.',
      });

    } catch (error) {
      next(error);
    }
  });
});

// ==========================================
// REMOVE PROFILE PHOTO
// ==========================================

router.delete('/photo', async (req, res, next) => {
  try {
    await db.query(
      `UPDATE rbac_users
       SET profile_photo_data = NULL,
           profile_photo_mime = NULL,
           profile_photo = NULL
       WHERE id = ?`,
      [req.user.id]
    );

    return res.json({
      message: 'Profile photo removed successfully.',
    });

  } catch (error) {
    next(error);
  }
});

// ==========================================
// PERSONAL EMAIL ROLE PROTECTION
// ==========================================

function allowPersonalEmail(req, res, next) {
  if (!['Doctor', 'Staff'].includes(req.user.role)) {
    return res.status(403).json({
      error: 'This feature is available only for Doctors and Staff.',
    });
  }

  next();
}

// ==========================================
// GET PERSONAL EMAIL
// ==========================================

router.get(
  '/personal-email',
  allowPersonalEmail,
  async (req, res, next) => {
    try {
      const [rows] = await db.query(
        `SELECT email,
                personal_email,
                personal_email_verified
         FROM rbac_users
         WHERE id = ?`,
        [req.user.id]
      );

      if (!rows.length) {
        return res.status(404).json({
          error: 'Account not found.',
        });
      }

      res.set('Cache-Control', 'private, no-store');

      return res.json({
        official_email: rows[0].email,
        personal_email: rows[0].personal_email || '',
        personal_email_verified:
          Boolean(rows[0].personal_email_verified),
      });

    } catch (error) {
      next(error);
    }
  }
);

// ==========================================
// UPDATE PERSONAL EMAIL
// ==========================================

router.put(
  '/personal-email',
  allowPersonalEmail,
  async (req, res, next) => {
    try {
      const rawEmail = req.body?.personal_email;

      if (typeof rawEmail !== 'string') {
        return res.status(400).json({
          error: 'Please enter a valid personal email.',
        });
      }

      const personalEmail = rawEmail
        .trim()
        .toLowerCase();

      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (
        !personalEmail ||
        personalEmail.length > 150 ||
        !emailPattern.test(personalEmail)
      ) {
        return res.status(400).json({
          error: 'Please enter a valid personal email address.',
        });
      }

      const [rows] = await db.query(
        `SELECT email,
                personal_email,
                personal_email_verified
         FROM rbac_users
         WHERE id = ?`,
        [req.user.id]
      );

      if (!rows.length) {
        return res.status(404).json({
          error: 'Account not found.',
        });
      }

      const account = rows[0];

      if (
        personalEmail ===
        String(account.email).trim().toLowerCase()
      ) {
        return res.status(400).json({
          error: 'Personal email must be different from your official email.',
        });
      }

      if (personalEmail === account.personal_email) {
        return res.json({
          message: 'Personal email is unchanged.',
          personal_email: personalEmail,
          personal_email_verified:
            Boolean(account.personal_email_verified),
        });
      }

      await db.query(
        `UPDATE rbac_users
         SET personal_email = ?,
             personal_email_verified = 0
         WHERE id = ?`,
        [personalEmail, req.user.id]
      );

      return res.json({
        message: 'Personal email saved. Verification is required.',
        personal_email: personalEmail,
        personal_email_verified: false,
      });

    } catch (error) {
      next(error);
    }
  }
);

module.exports = router;