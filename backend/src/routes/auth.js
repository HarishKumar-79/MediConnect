const express = require('express');
const ctrl = require('../controllers/authcontroller');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/login', ctrl.login);
router.post('/admin/login', ctrl.adminLogin);
router.post('/doctor/login', ctrl.doctorLogin);
router.post('/patient/login', ctrl.patientLogin);
router.post('/staff/login', ctrl.staffLogin);
router.post('/patient/register', ctrl.patientRegister);
router.get('/me', authenticate, ctrl.me);
router.post('/logout', authenticate, ctrl.logout);

module.exports = router;
