const Reservation = require('../models/Reservation');
const Car = require('../models/Car');
const Driver = require('../models/Driver');
const DriverAssignment = require('../models/DriverAssignment');
const DriverFee = require('../models/DriverFee');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { findByIdOrCode } = require('../utils/lookup');
const { getManagerCarIds, isCarInManagerScope } = require('../services/managerScopeService');
const { expireStaleAssignments } = require('../services/driverAvailabilityService');
const {
  createReservationAtomic,
  approveReservationRequest,
  rejectReservationRequest,
  sendDriverAssignmentRequest,
  updateAssignmentFee,
  cancelReservationRequest,
  updateReservationWorkflow
} = require('../services/reservationService');

async function buildEnrichedReservations(filter, search = '') {
  await expireStaleAssignments();

  let reservations = await Reservation.find(filter)
    .populate('customer', 'userId name email phone membership city')
    .populate('car', 'carCode name brand type registrationNumber image fuel mileage dailyRate city state assignedManager')
    .populate('assignedDriver', 'driverCode fullName phone availability rating city experience profilePhoto')
    .populate('managerId', 'userId name email city')
    .sort({ createdAt: -1 });

  if (search) {
    const q = search.trim().toLowerCase();
    reservations = reservations.filter(
      (r) =>
        r.bookingId.toLowerCase().includes(q) ||
        (r.customer?.name || '').toLowerCase().includes(q) ||
        (r.customer?.phone || '').toLowerCase().includes(q) ||
        (r.car?.name || '').toLowerCase().includes(q) ||
        (r.pickupLocation || '').toLowerCase().includes(q)
    );
  }

  const resIds = reservations.map((r) => r._id);
  const [assignments, driverFees] = await Promise.all([
    DriverAssignment.find({ reservationId: { $in: resIds } })
      .populate('driverId', 'driverCode fullName phone city rating experience profilePhoto')
      .populate('assignedBy', 'name role')
      .sort({ createdAt: -1 }),
    DriverFee.find({ reservationId: { $in: resIds } })
  ]);

  const asgMap = new Map();
  for (const a of assignments) {
    const key = a.reservationId.toString();
    if (!asgMap.has(key)) asgMap.set(key, []);
    asgMap.get(key).push(a);
  }
  const feeMap = new Map(driverFees.map((f) => [f.reservationId.toString(), f]));

  return reservations.map((r) => {
    const obj = r.toObject({ virtuals: true });
    const history = asgMap.get(r._id.toString()) || [];
    obj.assignmentHistory = history;
    obj.currentAssignment = history.find((a) => ['PENDING', 'ACCEPTED'].includes(a.assignmentStatus)) || history[0] || null;
    obj.driverFeeDetails = feeMap.get(r._id.toString()) || null;
    return obj;
  });
}

exports.getReservations = asyncHandler(async (req, res) => {
  const { status, bookingStatus, search } = req.query;
  const filter = {};

  if (req.user.role === 'CUSTOMER') {
    filter.customer = req.user._id;
  } else if (req.user.role === 'MANAGER') {
    const carIds = await getManagerCarIds(req.user);
    filter.car = { $in: carIds };
  } else if (req.user.role === 'DRIVER') {
    const driver = await Driver.findOne({ user: req.user._id });
    if (!driver) return res.json({ success: true, reservations: [] });
    filter.assignedDriver = driver._id;
  }

  if (status && status !== 'all') filter.status = status;
  if (bookingStatus && bookingStatus !== 'all') filter.bookingStatus = bookingStatus;

  const reservations = await buildEnrichedReservations(filter, search);
  res.json({ success: true, reservations });
});

exports.getMyReservations = asyncHandler(async (req, res) => {
  const { bookingStatus, status } = req.query;
  const filter = { customer: req.user._id };
  if (bookingStatus && bookingStatus !== 'all') filter.bookingStatus = bookingStatus;
  if (status && status !== 'all') filter.status = status;

  const reservations = await buildEnrichedReservations(filter);
  res.json({ success: true, reservations });
});

exports.getManagerReservationRequests = asyncHandler(async (req, res) => {
  const { bookingStatus, search } = req.query;
  const carIds = await getManagerCarIds(req.user);
  const filter = { car: { $in: carIds } };
  if (bookingStatus && bookingStatus !== 'all') filter.bookingStatus = bookingStatus;

  const reservations = await buildEnrichedReservations(filter, search);
  res.json({ success: true, reservations });
});

exports.getAdminReservationRequests = asyncHandler(async (req, res) => {
  const { bookingStatus, search } = req.query;
  const filter = {};
  if (bookingStatus && bookingStatus !== 'all') filter.bookingStatus = bookingStatus;

  const reservations = await buildEnrichedReservations(filter, search);
  res.json({ success: true, reservations });
});

exports.getReservationById = asyncHandler(async (req, res) => {
  await expireStaleAssignments();
  const reservation = await findByIdOrCode(Reservation, req.params.id, 'bookingId');
  if (!reservation) throw new AppError('Reservation not found.', 404);

  await reservation.populate([
    { path: 'customer', select: 'userId name email phone membership' },
    { path: 'car', select: 'carCode name brand type registrationNumber image fuel mileage dailyRate city assignedManager' },
    { path: 'assignedDriver', select: 'driverCode fullName phone availability rating city experience profilePhoto' }
  ]);

  if (req.user.role === 'CUSTOMER' && !reservation.customer._id.equals(req.user._id)) {
    throw new AppError('Access denied.', 403);
  }
  if (req.user.role === 'MANAGER' && !isCarInManagerScope(reservation.car, req.user)) {
    throw new AppError('Access denied. This reservation belongs to another manager.', 403);
  }
  if (req.user.role === 'DRIVER') {
    const driver = await Driver.findOne({ user: req.user._id });
    if (!driver || !reservation.assignedDriver || !reservation.assignedDriver._id.equals(driver._id)) {
      throw new AppError('Access denied.', 403);
    }
  }

  const [assignmentHistory, driverFeeDetails] = await Promise.all([
    DriverAssignment.find({ reservationId: reservation._id })
      .populate('driverId', 'driverCode fullName phone city rating experience profilePhoto')
      .sort({ createdAt: -1 }),
    DriverFee.findOne({ reservationId: reservation._id })
  ]);

  const obj = reservation.toObject({ virtuals: true });
  obj.assignmentHistory = assignmentHistory;
  obj.currentAssignment =
    assignmentHistory.find((a) => ['PENDING', 'ACCEPTED'].includes(a.assignmentStatus)) ||
    assignmentHistory[0] ||
    null;
  obj.driverFeeDetails = driverFeeDetails;

  res.json({ success: true, reservation: obj });
});

exports.createReservation = asyncHandler(async (req, res) => {
  let customerUser = req.user;

  if (['ADMIN', 'MANAGER'].includes(req.user.role) && req.body.customerId) {
    const foundCust = await findByIdOrCode(User, req.body.customerId, 'userId');
    if (!foundCust || foundCust.role !== 'CUSTOMER') {
      throw new AppError('Valid customer account required.', 400);
    }
    customerUser = foundCust;
  }

  const reservation = await createReservationAtomic({
    customerUser,
    carId: req.body.carId,
    pickupLocation: req.body.pickupLocation,
    dropoffLocation: req.body.dropoffLocation || req.body.dropLocation || req.body.pickupLocation,
    pickupDate: req.body.pickupDate,
    returnDate: req.body.returnDate,
    estimatedKm: req.body.estimatedKm,
    driverOption: req.body.driverOption,
    driverRequired: req.body.driverRequired,
    rentalType: req.body.rentalType,
    notes: req.body.notes || req.body.specialInstructions || '',
    customerPhone: req.body.customerPhone || '',
    paymentMethod: req.body.paymentMethod || 'UPI',
    includeFuelEstimate: Boolean(req.body.includeFuelEstimate)
  });

  await reservation.populate([
    { path: 'customer', select: 'userId name email phone membership' },
    { path: 'car', select: 'carCode name brand type registrationNumber image fuel mileage dailyRate city' }
  ]);

  res.status(201).json({
    success: true,
    message: `Booking request ${reservation.bookingId} submitted successfully.`,
    reservation
  });
});

exports.approveReservation = asyncHandler(async (req, res) => {
  const reservation = await approveReservationRequest({
    reservationId: req.params.id,
    actorUser: req.user
  });
  await reservation.populate([
    { path: 'customer', select: 'userId name email phone membership' },
    { path: 'car', select: 'carCode name brand type registrationNumber image fuel mileage dailyRate city' },
    { path: 'assignedDriver', select: 'driverCode fullName phone availability rating' }
  ]);
  res.json({
    success: true,
    message: `Reservation ${reservation.bookingId} approved (${reservation.bookingStatus}).`,
    reservation
  });
});

exports.rejectReservation = asyncHandler(async (req, res) => {
  const reservation = await rejectReservationRequest({
    reservationId: req.params.id,
    actorUser: req.user,
    rejectionReason: req.body.rejectionReason || req.body.reason
  });
  await reservation.populate([
    { path: 'customer', select: 'userId name email phone' },
    { path: 'car', select: 'carCode name registrationNumber' }
  ]);
  res.json({
    success: true,
    message: `Reservation ${reservation.bookingId} rejected.`,
    reservation
  });
});

exports.assignDriverRequest = asyncHandler(async (req, res) => {
  const {
    driverId,
    feeType,
    dailyRate,
    fixedFee,
    additionalAllowance,
    overtimeFee,
    managerAdjustment,
    expiresInMinutes
  } = req.body;

  if (!driverId) {
    throw new AppError('Please select a driver to send the assignment request.', 400);
  }

  const result = await sendDriverAssignmentRequest({
    reservationId: req.params.id,
    driverId,
    actorUser: req.user,
    feeType,
    dailyRate,
    fixedFee,
    additionalAllowance,
    overtimeFee,
    managerAdjustment,
    expiresInMinutes
  });

  await result.assignment.populate('driverId', 'driverCode fullName phone city rating');
  await result.reservation.populate([
    { path: 'customer', select: 'userId name email phone' },
    { path: 'car', select: 'carCode name registrationNumber city' }
  ]);

  res.status(201).json({
    success: true,
    message: `Assignment request ${result.assignment.assignmentCode} sent to ${result.assignment.driverId.fullName}.`,
    assignment: result.assignment,
    reservation: result.reservation,
    driverFee: result.driverFee
  });
});

exports.getReservationAssignment = asyncHandler(async (req, res) => {
  await expireStaleAssignments();
  const reservation = await findByIdOrCode(Reservation, req.params.id, 'bookingId');
  if (!reservation) throw new AppError('Reservation not found.', 404);

  const car = await Car.findById(reservation.car);
  if (req.user.role === 'MANAGER' && !isCarInManagerScope(car, req.user)) {
    throw new AppError('Access denied.', 403);
  }
  if (req.user.role === 'CUSTOMER' && !reservation.customer.equals(req.user._id)) {
    throw new AppError('Access denied.', 403);
  }

  const [assignments, driverFee] = await Promise.all([
    DriverAssignment.find({ reservationId: reservation._id })
      .populate('driverId', 'driverCode fullName phone city rating experience profilePhoto')
      .populate('assignedBy', 'name role')
      .sort({ createdAt: -1 }),
    DriverFee.findOne({ reservationId: reservation._id })
  ]);

  res.json({
    success: true,
    currentAssignment: assignments.find((a) => ['PENDING', 'ACCEPTED'].includes(a.assignmentStatus)) || assignments[0] || null,
    assignmentHistory: assignments,
    driverFee
  });
});

exports.updateAssignmentFeeHandler = asyncHandler(async (req, res) => {
  const result = await updateAssignmentFee({
    assignmentId: req.params.id,
    actorUser: req.user,
    feeType: req.body.feeType,
    dailyRate: req.body.dailyRate,
    fixedFee: req.body.fixedFee,
    additionalAllowance: req.body.additionalAllowance,
    overtimeFee: req.body.overtimeFee,
    managerAdjustment: req.body.managerAdjustment,
    adjustmentNote: req.body.adjustmentNote
  });

  res.json({
    success: true,
    message: result.reapprovalRequired
      ? 'Driver fee updated. Renewed driver approval is required before confirmation.'
      : 'Driver fee updated successfully.',
    ...result
  });
});

exports.cancelReservation = asyncHandler(async (req, res) => {
  const reservation = await cancelReservationRequest({
    reservationId: req.params.id,
    actorUser: req.user,
    cancelReason: req.body.cancelReason || req.body.reason
  });
  res.json({
    success: true,
    message: `Reservation ${reservation.bookingId} has been cancelled.`,
    reservation
  });
});

exports.updateReservation = asyncHandler(async (req, res) => {
  const reservation = await findByIdOrCode(Reservation, req.params.id, 'bookingId');
  if (!reservation) throw new AppError('Reservation not found.', 404);

  const updated = await updateReservationWorkflow({
    reservation,
    actorUser: req.user,
    updates: {
      status: req.body.status,
      assignedDriverId: req.body.assignedDriverId,
      paymentStatus: req.body.paymentStatus,
      cancelReason: req.body.cancelReason
    }
  });

  await updated.populate([
    { path: 'customer', select: 'userId name email phone membership' },
    { path: 'car', select: 'carCode name brand type registrationNumber image fuel mileage dailyRate city' },
    { path: 'assignedDriver', select: 'driverCode fullName phone availability' }
  ]);

  res.json({
    success: true,
    message: `Reservation ${updated.bookingId} updated.`,
    reservation: updated
  });
});
