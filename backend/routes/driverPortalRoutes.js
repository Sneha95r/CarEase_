const express = require('express');
const driverController = require('../controllers/driverController');
const { authenticate, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate, authorize('DRIVER'));

router.get('/assignment-requests', driverController.getDriverAssignmentRequests);
router.patch('/assignments/:id/accept', driverController.acceptAssignmentRequest);
router.patch('/assignments/:id/decline', driverController.declineAssignmentRequest);
router.get('/my-trips', driverController.getMyTrips);
router.get('/earnings', driverController.getMyEarnings);

module.exports = router;
