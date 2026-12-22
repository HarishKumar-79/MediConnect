const express = require('express');
const ctrl = require('../controllers/patientcontroller');
const { authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authorize('Admin'));

router.get('/', ctrl.getAllPatients);
router.get('/:id', ctrl.getPatient);
router.post('/', ctrl.createPatient);
router.put('/:id', ctrl.updatePatient);
router.delete('/:id', ctrl.deletePatient);

module.exports = router;