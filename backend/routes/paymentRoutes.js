const express = require('express');
const paymentController = require('../controllers/paymentController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', paymentController.getPayments);
router.patch('/:id', paymentController.updatePaymentStatus);

module.exports = router;
