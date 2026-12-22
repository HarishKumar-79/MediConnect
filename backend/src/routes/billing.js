const express = require('express');
const ctrl = require('../controllers/billingcontroller');
const { authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authorize('Admin'));

router.get('/', ctrl.getAllBills);
router.get('/:id', ctrl.getBill);
router.post('/', ctrl.createBill);
router.put('/:id', ctrl.updateBill);
router.delete('/:id', ctrl.deleteBill);

module.exports = router;