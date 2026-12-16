const express = require('express');
const reservationController = require('../controllers/reservationController');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { validateReservationCreate } = require('../middleware/validateMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', reservationController.getReservations);
router.get('/my', authorize('CUSTOMER'), reservationController.getMyReservations);
router.post('/', authorize('CUSTOMER', 'MANAGER', 'ADMIN'), validateReservationCreate, reservationController.createReservation);

router.patch('/:id/approve', authorize('ADMIN', 'MANAGER'), reservationController.approveReservation);
router.patch('/:id/reject', authorize('ADMIN', 'MANAGER'), reservationController.rejectReservation);
router.post('/:id/assign-driver', authorize('ADMIN', 'MANAGER'), reservationController.assignDriverRequest);
router.get('/:id/assignment', reservationController.getReservationAssignment);
router.post('/:id/cancel', reservationController.cancelReservation);

router.get('/:id', reservationController.getReservationById);
router.put('/:id', reservationController.updateReservation);

module.exports = router;
