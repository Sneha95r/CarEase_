const express = require('express');
const carController = require('../controllers/carController');
const { authenticate, authorize } = require('../middleware/authMiddleware');
const { validateCarPayload } = require('../middleware/validateMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', carController.getCars);
router.post('/', authorize('ADMIN', 'MANAGER'), validateCarPayload(false), carController.createCar);
router.get('/:id', carController.getCarById);
router.put('/:id', authorize('ADMIN', 'MANAGER'), validateCarPayload(true), carController.updateCar);
router.delete('/:id', authorize('ADMIN', 'MANAGER'), carController.deleteCar);

module.exports = router;
