const express = require('express');
const ctrl = require('../controllers/appointmentcontroller');
const { authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authorize('Admin'));

router.get('/', ctrl.getAllAppointments);
router.get('/:id', ctrl.getAppointment);
router.post('/', ctrl.createAppointment);
router.put('/:id', ctrl.updateAppointment);
router.delete('/:id', ctrl.deleteAppointment);

module.exports = router;