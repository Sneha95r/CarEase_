const express = require('express');
const reservationController = require('../controllers/reservationController');
const { authenticate, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate, authorize('ADMIN', 'MANAGER'));
router.patch('/:id/fee', reservationController.updateAssignmentFeeHandler);

module.exports = router;
