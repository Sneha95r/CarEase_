const Driver = require('../models/Driver');
const DriverAssignment = require('../models/DriverAssignment');
const DriverFee = require('../models/DriverFee');
const Reservation = require('../models/Reservation');
const Car = require('../models/Car');
const Trip = require('../models/Trip');
const Payment = require('../models/Payment');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { findByIdOrCode } = require('../utils/lookup');
const { syncCarAvailabilityForCar, driverAcceptAssignment, driverDeclineAssignment } = require('../services/reservationService');
const { getDriversAvailability, expireStaleAssignments } = require('../services/driverAvailabilityService');
const { isDriverInManagerScope } = require('../services/managerScopeService');

const VALID_TRIP_STATUSES = [
  'ASSIGNED',
  'ACCEPTED',
  'ON_THE_WAY',
  'TRIP_STARTED',
  'TRIP_COMPLETED',
  'CANCELLED'
];

exports.getDrivers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role === 'MANAGER') {
    const clauses = [{ assignedManager: req.user._id }];
    if (req.user.assignedCity && req.user.assignedCity.trim()) {
      clauses.push({ city: new RegExp(`^${req.user.assignedCity.trim()}$`, 'i') });
    }
    filter.$or = clauses;
  } else if (req.user.role === 'DRIVER') {
    filter.user = req.user._id;
  }

  const drivers = await Driver.find(filter)
    .populate('assignedVehicle', 'carCode name registrationNumber type city status')
    .populate('assignedManager', 'userId name email')
    .sort({ driverCode: 1 });

  res.json({ success: true, drivers });
});

exports.getAvailableDrivers = asyncHandler(async (req, res) => {
  let { pickupDate, returnDate, carType, reservationId } = req.query;
  let resolvedResId = null;

  if (reservationId) {
    const resDoc = await findByIdOrCode(Reservation, reservationId, 'bookingId');
    if (!resDoc) throw new AppError('Reservation not found.', 404);
    await resDoc.populate('car', 'type');
    resolvedResId = resDoc._id;
    pickupDate = pickupDate || resDoc.pickupDate;
    returnDate = returnDate || resDoc.returnDate;
    carType = carType || resDoc.car?.type;
  }

  const result = await getDriversAvailability({
    pickupDate,
    returnDate,
    carType,
    reservationId: resolvedResId,
    user: req.user
  });

  res.json({ success: true, ...result });
});

exports.getDriverAssignmentRequests = asyncHandler(async (req, res) => {
  await expireStaleAssignments();
  const driver = await Driver.findOne({ user: req.user._id });
  if (!driver) throw new AppError('Driver profile not found.', 404);

  const assignments = await DriverAssignment.find({ driverId: driver._id })
    .populate({
      path: 'reservationId',
      populate: [
        { path: 'car', select: 'carCode name brand model type registrationNumber fuel seats city image' },
        { path: 'customer', select: 'name phone city' }
      ]
    })
    .populate('assignedBy', 'name role')
    .sort({ sentAt: -1 });

  const resIds = assignments.map((a) => a.reservationId?._id).filter(Boolean);
  const fees = await DriverFee.find({ reservationId: { $in: resIds } });
  const feeMap = new Map(fees.map((f) => [f.reservationId.toString(), f]));

  const payload = assignments.map((a) => {
    const obj = a.toObject();
    obj.driverFeeDetails = a.reservationId ? feeMap.get(a.reservationId._id.toString()) || null : null;
    // Sanitize customer info to only name + contact phone (no private metadata)
    if (obj.reservationId && obj.reservationId.customer) {
      obj.reservationId.customer = {
        name: obj.reservationId.customer.name,
        phone: obj.reservationId.customer.phone,
        city: obj.reservationId.customer.city
      };
    }
    return obj;
  });

  res.json({ success: true, driver, assignments: payload });
});

exports.acceptAssignmentRequest = asyncHandler(async (req, res) => {
  const result = await driverAcceptAssignment({
    assignmentId: req.params.id,
    driverUser: req.user
  });

  res.json({
    success: true,
    message: `Assignment ${result.assignment.assignmentCode} accepted! Booking ${result.reservation.bookingId} is now CONFIRMED.`,
    ...result
  });
});

exports.declineAssignmentRequest = asyncHandler(async (req, res) => {
  const result = await driverDeclineAssignment({
    assignmentId: req.params.id,
    driverUser: req.user,
    declineReason: req.body?.declineReason || req.body?.reason || ''
  });

  res.json({
    success: true,
    message: `Assignment ${result.assignment.assignmentCode} declined. Booking returned to driver pool.`,
    ...result
  });
});

exports.getMyTrips = asyncHandler(async (req, res) => {
  const driver = await Driver.findOne({ user: req.user._id }).populate(
    'assignedVehicle',
    'carCode name brand model registrationNumber type fuel seats city status image'
  );
  if (!driver) throw new AppError('Driver profile not found.', 404);

  const trips = await Trip.find({ driver: driver._id })
    .populate('car', 'carCode name brand model registrationNumber type fuel seats image city')
    .populate('customer', 'userId name email phone city')
    .populate('reservation', 'bookingId confirmationId bookingStatus status paymentStatus totalAmount days driverFee baseCarFee rentalAmount notes')
    .populate('driverFeeId')
    .sort({ pickupDate: -1 });

  res.json({ success: true, driver, trips });
});

exports.getMyEarnings = asyncHandler(async (req, res) => {
  const driver = await Driver.findOne({ user: req.user._id });
  if (!driver) throw new AppError('Driver profile not found.', 404);

  const [fees, trips] = await Promise.all([
    DriverFee.find({ driverId: driver._id })
      .populate('reservationId', 'bookingId pickupDate returnDate pickupLocation dropoffLocation bookingStatus')
      .sort({ createdAt: -1 }),
    Trip.find({ driver: driver._id }).select('status driverEarnings')
  ]);

  const paidEarnings = fees
    .filter((f) => f.paymentStatus === 'PAID')
    .reduce((sum, f) => sum + (f.finalAmount || 0), 0);
  const agreedUpcoming = fees
    .filter((f) => f.paymentStatus === 'AGREED')
    .reduce((sum, f) => sum + (f.finalAmount || 0), 0);

  res.json({
    success: true,
    summary: {
      lifetimeEarnings: driver.totalEarnings || paidEarnings,
      paidEarnings,
      agreedUpcoming,
      totalTrips: driver.totalTrips,
      completedTripsCount: trips.filter((t) => t.status === 'TRIP_COMPLETED').length
    },
    fees
  });
});

exports.getDriverTrips = asyncHandler(async (req, res) => {
  let driver;
  if (req.params.id === 'me' && req.user.role === 'DRIVER') {
    driver = await Driver.findOne({ user: req.user._id });
  } else {
    driver = await findByIdOrCode(Driver, req.params.id, 'driverCode');
  }

  if (!driver) throw new AppError('Driver profile not found.', 404);

  if (req.user.role === 'DRIVER' && !driver.user.equals(req.user._id)) {
    throw new AppError('Access denied. You can only view your own assigned trips.', 403);
  }
  if (req.user.role === 'MANAGER' && !isDriverInManagerScope(driver, req.user)) {
    throw new AppError('Access denied. This driver belongs to another branch manager.', 403);
  }

  await driver.populate('assignedVehicle', 'carCode name brand model registrationNumber type fuel seats city status image');

  const trips = await Trip.find({ driver: driver._id })
    .populate('car', 'carCode name brand model registrationNumber type fuel seats image city')
    .populate('customer', 'userId name email phone city')
    .populate('reservation', 'bookingId confirmationId bookingStatus status paymentStatus totalAmount days driverFee baseCarFee rentalAmount notes')
    .populate('driverFeeId')
    .sort({ pickupDate: -1 });

  res.json({ success: true, driver, trips });
});

exports.toggleAvailability = asyncHandler(async (req, res) => {
  const driver =
    req.params.id === 'me' && req.user.role === 'DRIVER'
      ? await Driver.findOne({ user: req.user._id })
      : await findByIdOrCode(Driver, req.params.id, 'driverCode');

  if (!driver) throw new AppError('Driver profile not found.', 404);
  if (req.user.role === 'DRIVER' && !driver.user.equals(req.user._id)) {
    throw new AppError('Access denied.', 403);
  }
  if (req.user.role === 'MANAGER' && !isDriverInManagerScope(driver, req.user)) {
    throw new AppError('Access denied.', 403);
  }

  const next = req.body.availability || (driver.availability === 'active' ? 'off-duty' : 'active');
  if (!['active', 'on-trip', 'off-duty'].includes(next)) {
    throw new AppError('Invalid availability status.', 400);
  }
  driver.availability = next;
  await driver.save();

  res.json({ success: true, message: `Duty status updated to ${next}.`, driver });
});

exports.updateTripStatus = asyncHandler(async (req, res) => {
  const { status, note } = req.body;
  if (!VALID_TRIP_STATUSES.includes(status)) {
    throw new AppError(`Invalid trip status. Allowed: ${VALID_TRIP_STATUSES.join(', ')}`, 400);
  }

  const trip = await findByIdOrCode(Trip, req.params.tripId, 'tripCode');
  if (!trip) throw new AppError('Trip not found.', 404);

  if (req.user.role === 'DRIVER' && !trip.driverUser.equals(req.user._id)) {
    throw new AppError('Access denied. You can only update trips assigned to you.', 403);
  }

  const previousStatus = trip.status;
  trip.status = status;
  trip.statusHistory.push({
    status,
    timestamp: new Date(),
    note: note || `Updated by ${req.user.name}`
  });
  await trip.save();

  const reservation = await Reservation.findById(trip.reservation);
  const driver = await Driver.findById(trip.driver);

  if (reservation) {
    reservation.tripStatus = status;
    if (status === 'ACCEPTED' || status === 'ON_THE_WAY') {
      if (reservation.status === 'pending') reservation.status = 'approved';
    } else if (status === 'TRIP_STARTED') {
      reservation.status = 'in-progress';
      reservation.bookingStatus = 'ACTIVE';
      reservation.statusTimeline.push({
        status: 'ACTIVE',
        label: 'Trip Started',
        message: `${driver?.fullName || 'Driver'} started the trip.`,
        actorRole: 'DRIVER',
        timestamp: new Date()
      });
    } else if (status === 'TRIP_COMPLETED') {
      reservation.status = 'completed';
      reservation.bookingStatus = 'COMPLETED';
      reservation.paymentStatus = 'Paid';
      reservation.statusTimeline.push({
        status: 'COMPLETED',
        label: 'Trip Completed',
        message: `${driver?.fullName || 'Driver'} completed the trip.`,
        actorRole: 'DRIVER',
        timestamp: new Date()
      });
      await Payment.updateOne(
        { reservation: reservation._id },
        { $set: { status: 'Paid', paidAt: new Date() } }
      );
      await DriverFee.updateOne(
        { reservationId: reservation._id },
        { $set: { paymentStatus: 'PAID' } }
      );
    } else if (status === 'CANCELLED') {
      reservation.status = 'cancelled';
      reservation.bookingStatus = 'CANCELLED';
      reservation.cancelReason = note || 'Trip cancelled by driver';
      reservation.cancelledAt = new Date();
      if (['Advance Paid', 'Paid'].includes(reservation.paymentStatus)) {
        reservation.paymentStatus = 'Refunded';
      }
      await Payment.updateOne(
        { reservation: reservation._id },
        { $set: { status: reservation.paymentStatus } }
      );
      await DriverFee.updateOne(
        { reservationId: reservation._id },
        { $set: { paymentStatus: 'CANCELLED' } }
      );
    }
    await reservation.save();
    await syncCarAvailabilityForCar(reservation.car);
  }

  if (driver) {
    if (status === 'ON_THE_WAY' || status === 'TRIP_STARTED') {
      driver.availability = 'on-trip';
    } else if (status === 'TRIP_COMPLETED') {
      driver.availability = 'active';
      if (previousStatus !== 'TRIP_COMPLETED') {
        driver.totalTrips += 1;
        driver.totalEarnings += trip.driverEarnings || 0;
      }
    } else if (status === 'CANCELLED') {
      driver.availability = 'active';
    }
    await driver.save();
  }

  await trip.populate([
    { path: 'car', select: 'carCode name brand model registrationNumber type fuel seats image city' },
    { path: 'customer', select: 'userId name email phone city' },
    { path: 'reservation', select: 'bookingId confirmationId bookingStatus status paymentStatus totalAmount days driverFee baseCarFee rentalAmount' }
  ]);

  res.json({
    success: true,
    message: `Trip ${trip.tripCode} status updated to ${status}.`,
    trip
  });
});
