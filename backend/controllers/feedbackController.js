const Feedback = require('../models/Feedback');
const Reservation = require('../models/Reservation');
const Car = require('../models/Car');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { findByIdOrCode, generateCode } = require('../utils/lookup');
const { getManagerCarIds, isCarInManagerScope } = require('../services/managerScopeService');

exports.getFeedback = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role === 'CUSTOMER') {
    filter.customer = req.user._id;
  } else if (req.user.role === 'MANAGER') {
    const carIds = await getManagerCarIds(req.user);
    filter.car = { $in: carIds };
  }

  const feedback = await Feedback.find(filter)
    .populate('customer', 'userId name email')
    .populate('car', 'carCode name brand image')
    .populate('reservation', 'bookingId pickupDate returnDate')
    .sort({ createdAt: -1 });

  res.json({ success: true, feedback });
});

exports.createFeedback = asyncHandler(async (req, res) => {
  const { reservationId, rating, comment, category } = req.body;
  const reservation = await findByIdOrCode(Reservation, reservationId, 'bookingId');
  if (!reservation) {
    throw new AppError('Reservation not found.', 404);
  }
  if (!reservation.customer.equals(req.user._id)) {
    throw new AppError('You can only review your own completed trips.', 403);
  }
  if (reservation.status !== 'completed') {
    throw new AppError('You can only submit feedback for completed trips.', 400);
  }

  const existing = await Feedback.findOne({ reservation: reservation._id });
  if (existing) {
    throw new AppError('Feedback has already been submitted for this trip.', 409);
  }

  const created = await Feedback.create({
    feedbackCode: generateCode('FBD'),
    reservation: reservation._id,
    customer: req.user._id,
    car: reservation.car,
    rating: Number(rating),
    category: category || 'Overall Experience',
    comment: comment.trim()
  });

  reservation.reviewed = true;
  await reservation.save();

  await created.populate([
    { path: 'customer', select: 'userId name email' },
    { path: 'car', select: 'carCode name brand image' },
    { path: 'reservation', select: 'bookingId pickupDate returnDate' }
  ]);

  res.status(201).json({
    success: true,
    message: 'Thank you for your feedback!',
    feedback: created
  });
});

exports.respondToFeedback = asyncHandler(async (req, res) => {
  const { responseText } = req.body;
  if (!responseText || !String(responseText).trim()) {
    throw new AppError('Response text cannot be empty.', 400);
  }

  const feedback = await findByIdOrCode(Feedback, req.params.id, 'feedbackCode');
  if (!feedback) {
    throw new AppError('Feedback entry not found.', 404);
  }

  if (req.user.role === 'MANAGER') {
    const car = await Car.findById(feedback.car);
    if (!car || !isCarInManagerScope(car, req.user)) {
      throw new AppError('Access denied. This review is for a vehicle managed by another manager.', 403);
    }
  }

  feedback.managerResponse = String(responseText).trim();
  feedback.respondedBy = req.user._id;
  feedback.respondedAt = new Date();
  await feedback.save();

  await feedback.populate([
    { path: 'customer', select: 'userId name email' },
    { path: 'car', select: 'carCode name brand image' }
  ]);

  res.json({ success: true, message: 'Response posted successfully.', feedback });
});
