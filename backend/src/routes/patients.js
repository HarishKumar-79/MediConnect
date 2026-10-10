const express = require('express');
const ctrl = require('../controllers/patientcontroller');
const { authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', ctrl.getAllPatients);
router.get('/:id', ctrl.getPatient);
router.post('/', authorize('Admin'), ctrl.createPatient);
router.put('/:id', authorize('Admin'), ctrl.updatePatient);
router.delete('/:id', authorize('Admin'), ctrl.deletePatient);

module.exports = router;
