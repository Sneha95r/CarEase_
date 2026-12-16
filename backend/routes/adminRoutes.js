const express = require('express');
const adminController = require('../controllers/adminController');
const reservationController = require('../controllers/reservationController');
const { authenticate, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate, authorize('ADMIN'));

router.get('/dashboard', adminController.getDashboard);
router.get('/users', adminController.getUsers);
router.post('/users', adminController.createUser);
router.patch('/users/:id/status', adminController.toggleUserStatus);
router.get('/managers', adminController.getManagers);
router.get('/drivers', adminController.getDrivers);
router.get('/reservations', adminController.getReservations);
router.get('/reservation-requests', reservationController.getAdminReservationRequests);

module.exports = router;
