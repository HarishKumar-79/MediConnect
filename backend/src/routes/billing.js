const express = require('express');
const ctrl = require('../controllers/billingcontroller');
const { authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', ctrl.getAllBills);
router.get('/:id', ctrl.getBill);
router.post('/', authorize('Admin'), ctrl.createBill);
router.put('/:id', authorize('Admin', 'Patient'), ctrl.updateBill);
router.delete('/:id', authorize('Admin'), ctrl.deleteBill);

module.exports = router;
