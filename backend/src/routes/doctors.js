const express = require('express');
const ctrl = require('../controllers/doctorcontroller');
const { authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', ctrl.getAllDoctors);
router.get('/:id', ctrl.getDoctor);
router.post('/', authorize('Admin'), ctrl.createDoctor);
router.put('/:id', authorize('Admin'), ctrl.updateDoctor);
router.delete('/:id', authorize('Admin'), ctrl.deleteDoctor);

module.exports = router;
