const express = require('express');
const driverController = require('../controllers/driverController');
const { authenticate, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', authorize('ADMIN', 'MANAGER', 'DRIVER'), driverController.getDrivers);
router.get('/available', authorize('ADMIN', 'MANAGER'), driverController.getAvailableDrivers);
router.get('/:id/trips', authorize('ADMIN', 'MANAGER', 'DRIVER'), driverController.getDriverTrips);
router.patch('/:id/availability', authorize('ADMIN', 'MANAGER', 'DRIVER'), driverController.toggleAvailability);
router.patch('/trips/:tripId/status', authorize('ADMIN', 'MANAGER', 'DRIVER'), driverController.updateTripStatus);

module.exports = router;
