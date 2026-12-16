const express = require('express');
const feedbackController = require('../controllers/feedbackController');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { validateFeedbackCreate } = require('../middleware/validateMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', feedbackController.getFeedback);
router.post('/', authorize('CUSTOMER'), validateFeedbackCreate, feedbackController.createFeedback);
router.put('/:id/respond', authorize('ADMIN', 'MANAGER'), feedbackController.respondToFeedback);

module.exports = router;
