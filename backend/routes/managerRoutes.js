const express = require('express');
const reservationController = require('../controllers/reservationController');
const { authenticate, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate, authorize('MANAGER', 'ADMIN'));
router.get('/reservation-requests', reservationController.getManagerReservationRequests);

module.exports = router;
