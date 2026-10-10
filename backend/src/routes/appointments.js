const express = require('express');
const ctrl = require('../controllers/appointmentcontroller');
const { authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', ctrl.getAllAppointments);
router.get('/:id', ctrl.getAppointment);
router.post('/', ctrl.createAppointment);
router.put('/:id', authorize('Admin', 'Doctor'), ctrl.updateAppointment);
router.delete('/:id', authorize('Admin'), ctrl.deleteAppointment);

module.exports = router;
