const Payment = require('../models/Payment');
const Reservation = require('../models/Reservation');
const Car = require('../models/Car');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { findByIdOrCode } = require('../utils/lookup');
const { getManagerCarIds, isCarInManagerScope } = require('../services/managerScopeService');

exports.getPayments = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role === 'CUSTOMER') {
    filter.customer = req.user._id;
  } else if (req.user.role === 'MANAGER') {
    const carIds = await getManagerCarIds(req.user);
    const managedRes = await Reservation.find({
      car: { $in: carIds }
    }).select('_id');
    filter.reservation = { $in: managedRes.map((r) => r._id) };
  }

  const payments = await Payment.find(filter)
    .populate('customer', 'userId name email')
    .populate({
      path: 'reservation',
      select: 'bookingId status pickupDate returnDate car',
      populate: { path: 'car', select: 'carCode name registrationNumber' }
    })
    .sort({ createdAt: -1 });

  res.json({ success: true, payments });
});

exports.updatePaymentStatus = asyncHandler(async (req, res) => {
  const payment = await findByIdOrCode(Payment, req.params.id, 'paymentCode');
  if (!payment) {
    throw new AppError('Payment record not found.', 404);
  }

  const reservation = await Reservation.findById(payment.reservation).populate('car');
  if (req.user.role === 'CUSTOMER' && !payment.customer.equals(req.user._id)) {
    throw new AppError('Access denied.', 403);
  }
  if (
    req.user.role === 'MANAGER' &&
    (!reservation?.car || !isCarInManagerScope(reservation.car, req.user))
  ) {
    throw new AppError('Access denied.', 403);
  }

  const { status, method } = req.body;
  if (status) payment.status = status;
  if (method) payment.method = method;
  if (status === 'Paid' || status === 'Advance Paid') {
    payment.paidAt = new Date();
    if (!payment.transactionRef) {
      payment.transactionRef = `TXN-IN-${Math.floor(100000 + Math.random() * 900000)}`;
    }
  }
  await payment.save();

  if (reservation && status) {
    reservation.paymentStatus = status;
    await reservation.save();
  }

  res.json({ success: true, payment });
});
