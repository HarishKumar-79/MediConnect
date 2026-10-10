const express = require('express');
const ctrl = require('../controllers/departmentcontroller');
const { authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', ctrl.getAllDepartments);
router.get('/:id', ctrl.getDepartment);
router.post('/', authorize('Admin'), ctrl.createDepartment);
router.put('/:id', authorize('Admin'), ctrl.updateDepartment);
router.delete('/:id', authorize('Admin'), ctrl.deleteDepartment);

module.exports = router;
