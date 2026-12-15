const { runWithTransaction } = require('../config/db');
const Car = require('../models/Car');
const Driver = require('../models/Driver');
const Reservation = require('../models/Reservation');
const DriverAssignment = require('../models/DriverAssignment');
const DriverFee = require('../models/DriverFee');
const Trip = require('../models/Trip');
const Payment = require('../models/Payment');
const AppError = require('../utils/AppError');
const { calculateDays, calculateItemizedPricing, calculateDriverFeeBreakdown, DRIVER_DAILY_RATE } = require('../utils/pricing');
const { findByIdOrCode, generateCode } = require('../utils/lookup');
const { createNotification, notifyAdmins, notifyManagersForCar } = require('./notificationService');
const { checkDriverEligibility, expireStaleAssignments } = require('./driverAvailabilityService');
const { isCarInManagerScope, isDriverInManagerScope } = require('./managerScopeService');

const ACTIVE_BOOKING_STATUSES = [
  'REQUESTED',
  'UNDER_REVIEW',
  'APPROVED',
  'DRIVER_SEARCHING',
  'DRIVER_REQUESTED',
  'DRIVER_ACCEPTED',
  'CONFIRMED',
  'ACTIVE'
];

function mapBookingStatusToLegacy(bookingStatus) {
  if (['REQUESTED', 'UNDER_REVIEW'].includes(bookingStatus)) return 'pending';
  if (['APPROVED', 'DRIVER_SEARCHING', 'DRIVER_REQUESTED', 'DRIVER_ACCEPTED', 'CONFIRMED'].includes(bookingStatus)) return 'approved';
  if (bookingStatus === 'ACTIVE') return 'in-progress';
  if (bookingStatus === 'COMPLETED') return 'completed';
  return 'cancelled';
}

async function syncCarAvailabilityForCar(carId, session = null) {
  const activeQuery = Reservation.findOne({
    car: carId,
    bookingStatus: 'ACTIVE'
  });
  const activeRes = session ? await activeQuery.session(session) : await activeQuery;

  const carQuery = Car.findById(carId);
  const car = session ? await carQuery.session(session) : await carQuery;
  if (!car || car.status === 'maintenance' || car.status === 'disabled') return;

  const targetStatus = activeRes ? 'rented' : 'available';
  if (car.status !== targetStatus) {
    car.status = targetStatus;
    await car.save(session ? { session } : undefined);
  }
}

async function createReservationAtomic({
  customerUser,
  carId,
  pickupLocation,
  dropoffLocation,
  pickupDate,
  returnDate,
  estimatedKm,
  driverOption,
  driverRequired,
  rentalType,
  notes = '',
  customerPhone = '',
  paymentMethod = 'UPI',
  includeFuelEstimate = false
}) {
  const created = await runWithTransaction(async (session) => {
    const carQuery = findByIdOrCode(Car, carId, 'carCode');
    const car = session ? await carQuery.session(session) : await carQuery;
    if (!car) {
      throw new AppError('Selected vehicle was not found.', 404);
    }
    if (car.status === 'disabled' || car.status === 'maintenance') {
      throw new AppError(`Vehicle ${car.name} is currently unavailable (${car.status}).`, 400);
    }

    const start = new Date(pickupDate);
    const end = new Date(returnDate);
    const days = calculateDays(start, end);
    if (days <= 0) {
      throw new AppError('Return date must be strictly after pickup date.', 400);
    }

    // Overlap check on the vehicle
    const overlapFilter = {
      car: car._id,
      bookingStatus: { $in: ACTIVE_BOOKING_STATUSES },
      pickupDate: { $lt: end },
      returnDate: { $gt: start }
    };
    const overlapQuery = Reservation.findOne(overlapFilter);
    const overlapping = session ? await overlapQuery.session(session) : await overlapQuery;
    if (overlapping) {
      throw new AppError(
        `This vehicle already has a booking (${overlapping.bookingId}) overlapping the selected dates.`,
        409
      );
    }

    const needsDriver =
      Boolean(driverRequired) ||
      rentalType === 'DRIVER_ASSISTED' ||
      driverOption === 'Assigned Driver';

    const resolvedDriverOption = needsDriver ? 'Assigned Driver' : 'Self-Drive';
    const resolvedRentalType = needsDriver ? 'DRIVER_ASSISTED' : 'SELF_DRIVE';

    const pricing = calculateItemizedPricing({
      dailyRate: car.dailyRate,
      days,
      fuelType: car.fuel,
      mileage: car.mileage,
      estimatedKm: estimatedKm || days * 100,
      driverOption: resolvedDriverOption,
      driverRequired: needsDriver,
      driverDailyRate: DRIVER_DAILY_RATE,
      includeFuelEstimate
    });

    const bookingId = generateCode('RES');
    const reservationDoc = new Reservation({
      bookingId,
      customer: customerUser._id,
      car: car._id,
      managerId: car.assignedManager,
      bookingDetails: {
        customerName: customerUser.name,
        customerEmail: customerUser.email,
        customerPhone: customerPhone || customerUser.phone || '',
        carName: car.name,
        specialInstructions: notes || ''
      },
      pickupLocation: pickupLocation.trim(),
      dropoffLocation: (dropoffLocation || pickupLocation).trim(),
      pickupDate: start,
      returnDate: end,
      days: pricing.days,
      dailyRate: pricing.dailyRate,
      baseCarFee: pricing.baseCarFee,
      rentalAmount: pricing.rentalAmount,
      estimatedKm: pricing.estimatedKm,
      fuelType: pricing.fuelType,
      mileage: pricing.mileage,
      fuelUnitPrice: pricing.fuelUnitPrice,
      fuelCost: pricing.fuelCost,
      otherCharges: pricing.otherCharges,
      rentalType: resolvedRentalType,
      driverOption: resolvedDriverOption,
      driverRequired: needsDriver,
      assignedDriver: null, // Never auto-assigned without driver acceptance
      driverFeePerDay: pricing.driverFeePerDay,
      driverCost: pricing.driverCost,
      driverFee: pricing.driverFee,
      totalAmount: pricing.totalAmount,
      paymentStatus: 'Advance Pending',
      bookingStatus: 'REQUESTED',
      status: 'pending',
      tripStatus: 'NONE',
      notes: notes || '',
      statusTimeline: [
        {
          status: 'REQUESTED',
          label: 'Booking Request Received',
          message: `${customerUser.name} requested ${car.name} (${resolvedRentalType === 'DRIVER_ASSISTED' ? 'Driver Assisted' : 'Self-Drive'}).`,
          actorRole: 'CUSTOMER',
          timestamp: new Date()
        }
      ]
    });

    await reservationDoc.save(session ? { session } : undefined);

    const paymentDoc = new Payment({
      paymentCode: generateCode('PAY'),
      reservation: reservationDoc._id,
      customer: customerUser._id,
      amount: pricing.totalAmount,
      baseCarFee: pricing.baseCarFee,
      fuelCost: pricing.fuelCost,
      driverCost: pricing.driverCost,
      method: paymentMethod,
      status: 'Advance Pending'
    });
    await paymentDoc.save(session ? { session } : undefined);

    if (needsDriver) {
      const feeBreak = calculateDriverFeeBreakdown({
        feeType: 'PER_DAY',
        dailyRate: DRIVER_DAILY_RATE,
        days: pricing.days
      });
      const feeDoc = new DriverFee({
        feeCode: generateCode('FEE'),
        reservationId: reservationDoc._id,
        driverId: null,
        feeType: 'PER_DAY',
        dailyRate: feeBreak.dailyRate,
        numberOfDays: feeBreak.numberOfDays,
        baseFee: feeBreak.baseFee,
        finalAmount: feeBreak.finalAmount,
        currency: 'INR',
        paymentStatus: 'PROPOSED',
        driverAgreed: false
      });
      await feeDoc.save(session ? { session } : undefined);
    }

    return { reservationDoc, car };
  });

  const { reservationDoc, car } = created;
  await Promise.all([
    createNotification({
      recipientId: customerUser._id,
      recipientRole: 'CUSTOMER',
      title: 'Booking Request Received',
      message: `Your booking request ${reservationDoc.bookingId} for ${car.name} has been submitted for review.`,
      notificationType: 'BOOKING_REQUESTED',
      relatedReservationId: reservationDoc._id
    }),
    notifyAdmins({
      title: 'New Customer Booking Request',
      message: `${customerUser.name} requested ${car.name} (${reservationDoc.bookingId}).`,
      notificationType: 'BOOKING_REQUESTED',
      relatedReservationId: reservationDoc._id
    }),
    notifyManagersForCar({
      car,
      title: 'New Customer Booking Request',
      message: `${customerUser.name} requested ${car.name} (${reservationDoc.bookingId}).`,
      notificationType: 'BOOKING_REQUESTED',
      relatedReservationId: reservationDoc._id
    })
  ]);

  return reservationDoc;
}

async function approveReservationRequest({ reservationId, actorUser }) {
  const reservation = await findByIdOrCode(Reservation, reservationId, 'bookingId');
  if (!reservation) throw new AppError('Reservation not found.', 404);

  const car = await Car.findById(reservation.car);
  if (!car) throw new AppError('Associated vehicle not found.', 404);
  if (!isCarInManagerScope(car, actorUser)) {
    throw new AppError('Access denied. This booking belongs to another branch manager.', 403);
  }
  if (!['REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'DRIVER_SEARCHING'].includes(reservation.bookingStatus)) {
    throw new AppError(`Cannot approve booking in "${reservation.bookingStatus}" state.`, 400);
  }

  // Verify no overlapping CONFIRMED / ACTIVE booking on this car
  const conflict = await Reservation.findOne({
    _id: { $ne: reservation._id },
    car: car._id,
    bookingStatus: { $in: ['CONFIRMED', 'ACTIVE', 'DRIVER_ACCEPTED'] },
    pickupDate: { $lt: reservation.returnDate },
    returnDate: { $gt: reservation.pickupDate }
  });
  if (conflict) {
    throw new AppError(`Vehicle has a conflicting confirmed booking (${conflict.bookingId}).`, 409);
  }

  reservation.managerId = actorUser._id;

  if (!reservation.driverRequired) {
    reservation.bookingStatus = 'CONFIRMED';
    reservation.status = 'approved';
    reservation.confirmationId = reservation.confirmationId || `CONF-${reservation.bookingId.replace('RES-', '')}`;
    reservation.statusTimeline.push(
      {
        status: 'APPROVED',
        label: 'Request Approved',
        message: `${actorUser.name} (${actorUser.role}) approved the self-drive request.`,
        actorRole: actorUser.role,
        timestamp: new Date()
      },
      {
        status: 'CONFIRMED',
        label: 'Booking Confirmed',
        message: `Self-drive booking confirmed (${reservation.confirmationId}).`,
        actorRole: 'SYSTEM',
        timestamp: new Date()
      }
    );
    await reservation.save();

    await Promise.all([
      createNotification({
        recipientId: reservation.customer,
        recipientRole: 'CUSTOMER',
        title: 'Booking Confirmed!',
        message: `Your self-drive booking ${reservation.bookingId} (${reservation.confirmationId}) for ${car.name} is confirmed.`,
        notificationType: 'BOOKING_CONFIRMED',
        relatedReservationId: reservation._id
      }),
      notifyAdmins({
        title: 'Self-Drive Booking Confirmed',
        message: `${reservation.bookingId} was approved and confirmed by ${actorUser.name}.`,
        notificationType: 'BOOKING_CONFIRMED',
        relatedReservationId: reservation._id
      })
    ]);

    return reservation;
  }

  // Driver-assisted: approve & enter DRIVER_SEARCHING
  if (['REQUESTED', 'UNDER_REVIEW'].includes(reservation.bookingStatus)) {
    reservation.bookingStatus = 'DRIVER_SEARCHING';
    reservation.status = 'approved';
    reservation.statusTimeline.push(
      {
        status: 'APPROVED',
        label: 'Request Approved',
        message: `${actorUser.name} (${actorUser.role}) approved the booking request.`,
        actorRole: actorUser.role,
        timestamp: new Date()
      },
      {
        status: 'DRIVER_SEARCHING',
        label: 'Searching Available Drivers',
        message: 'Looking for an eligible driver to assign to this trip.',
        actorRole: 'SYSTEM',
        timestamp: new Date()
      }
    );
    await reservation.save();

    await Promise.all([
      createNotification({
        recipientId: reservation.customer,
        recipientRole: 'CUSTOMER',
        title: 'Booking Request Approved',
        message: `Your booking ${reservation.bookingId} for ${car.name} was approved. We are assigning an available driver.`,
        notificationType: 'BOOKING_APPROVED',
        relatedReservationId: reservation._id
      }),
      notifyAdmins({
        title: 'Booking Approved — Driver Needed',
        message: `${reservation.bookingId} approved by ${actorUser.name}. Ready for driver assignment.`,
        notificationType: 'BOOKING_APPROVED',
        relatedReservationId: reservation._id
      })
    ]);
  }

  return reservation;
}

async function rejectReservationRequest({ reservationId, actorUser, rejectionReason }) {
  const reservation = await findByIdOrCode(Reservation, reservationId, 'bookingId');
  if (!reservation) throw new AppError('Reservation not found.', 404);

  const car = await Car.findById(reservation.car);
  if (actorUser.role === 'MANAGER' && !isCarInManagerScope(car, actorUser)) {
    throw new AppError('Access denied. This booking belongs to another branch manager.', 403);
  }
  if (['COMPLETED', 'CANCELLED', 'REJECTED'].includes(reservation.bookingStatus)) {
    throw new AppError(`Cannot reject booking in "${reservation.bookingStatus}" state.`, 400);
  }

  const reason = (rejectionReason || '').trim() || 'Rejected by management';
  reservation.bookingStatus = 'REJECTED';
  reservation.status = 'cancelled';
  reservation.rejectionReason = reason;
  reservation.cancelReason = reason;
  reservation.cancelledAt = new Date();
  reservation.statusTimeline.push({
    status: 'REJECTED',
    label: 'Request Rejected',
    message: `Rejected by ${actorUser.name}: ${reason}`,
    actorRole: actorUser.role,
    timestamp: new Date()
  });
  await reservation.save();

  // Cancel any pending/accepted assignments & release driver
  const activeAsgs = await DriverAssignment.find({
    reservationId: reservation._id,
    assignmentStatus: { $in: ['PENDING', 'ACCEPTED'] }
  }).populate('driverId', 'user');

  for (const asg of activeAsgs) {
    asg.assignmentStatus = 'CANCELLED';
    asg.respondedAt = new Date();
    await asg.save();
    if (asg.driverId?.user) {
      await createNotification({
        recipientId: asg.driverId.user,
        recipientRole: 'DRIVER',
        title: 'Assignment Cancelled',
        message: `Booking ${reservation.bookingId} was rejected/cancelled: ${reason}`,
        notificationType: 'ASSIGNMENT_CANCELLED',
        relatedReservationId: reservation._id
      });
    }
  }

  await DriverFee.updateOne({ reservationId: reservation._id }, { $set: { paymentStatus: 'CANCELLED' } });
  await Trip.updateOne(
    { reservation: reservation._id },
    { $set: { status: 'CANCELLED' }, $push: { statusHistory: { status: 'CANCELLED', timestamp: new Date(), note: reason } } }
  );
  await syncCarAvailabilityForCar(reservation.car);

  await createNotification({
    recipientId: reservation.customer,
    recipientRole: 'CUSTOMER',
    title: 'Booking Request Rejected',
    message: `Your booking ${reservation.bookingId} was rejected. Reason: ${reason}`,
    notificationType: 'BOOKING_REJECTED',
    relatedReservationId: reservation._id
  });

  return reservation;
}

async function sendDriverAssignmentRequest({
  reservationId,
  driverId,
  actorUser,
  feeType = 'PER_DAY',
  dailyRate,
  fixedFee = 0,
  additionalAllowance = 0,
  overtimeFee = 0,
  managerAdjustment = 0,
  expiresInMinutes = 1440
}) {
  await expireStaleAssignments();

  const reservation = await findByIdOrCode(Reservation, reservationId, 'bookingId');
  if (!reservation) throw new AppError('Reservation not found.', 404);
  if (!reservation.driverRequired) {
    throw new AppError('This is a self-drive booking and does not require a driver.', 400);
  }

  const car = await Car.findById(reservation.car);
  if (!car) throw new AppError('Vehicle not found.', 404);
  if (actorUser.role === 'MANAGER' && !isCarInManagerScope(car, actorUser)) {
    throw new AppError('Access denied. This booking belongs to another branch manager.', 403);
  }

  if (!['APPROVED', 'DRIVER_SEARCHING'].includes(reservation.bookingStatus)) {
    throw new AppError(
      `Booking must be approved / in DRIVER_SEARCHING state before sending a driver request (current: ${reservation.bookingStatus}).`,
      400
    );
  }

  const driver = await findByIdOrCode(Driver, driverId, 'driverCode');
  if (!driver) throw new AppError('Selected driver not found.', 404);
  await driver.populate('user', 'isActive name');

  if (actorUser.role === 'MANAGER' && !isDriverInManagerScope(driver, actorUser)) {
    throw new AppError('Access denied. Selected driver is not in your branch scope.', 403);
  }

  const eligibility = await checkDriverEligibility({
    driver,
    pickupDate: reservation.pickupDate,
    returnDate: reservation.returnDate,
    carType: car.type,
    reservationId: reservation._id
  });
  if (!eligibility.eligible) {
    throw new AppError(`Driver ${driver.fullName} is not eligible: ${eligibility.reason}`, 409);
  }

  const effectiveDailyRate =
    dailyRate !== undefined ? Number(dailyRate) : driver.expectedDailyRate || DRIVER_DAILY_RATE;

  const feeBreak = calculateDriverFeeBreakdown({
    feeType,
    dailyRate: effectiveDailyRate,
    fixedFee,
    days: reservation.days,
    additionalAllowance,
    overtimeFee,
    managerAdjustment
  });

  // Persist or update DriverFee
  let driverFeeDoc = await DriverFee.findOne({ reservationId: reservation._id });
  if (!driverFeeDoc) {
    driverFeeDoc = new DriverFee({
      feeCode: generateCode('FEE'),
      reservationId: reservation._id
    });
  }
  driverFeeDoc.driverId = driver._id;
  driverFeeDoc.feeType = feeBreak.feeType;
  driverFeeDoc.dailyRate = feeBreak.dailyRate;
  driverFeeDoc.numberOfDays = feeBreak.numberOfDays;
  driverFeeDoc.baseFee = feeBreak.baseFee;
  driverFeeDoc.additionalAllowance = feeBreak.additionalAllowance;
  driverFeeDoc.overtimeFee = feeBreak.overtimeFee;
  driverFeeDoc.managerAdjustment = feeBreak.managerAdjustment;
  driverFeeDoc.finalAmount = feeBreak.finalAmount;
  driverFeeDoc.paymentStatus = 'PROPOSED';
  driverFeeDoc.driverAgreed = false;
  driverFeeDoc.agreedAt = null;
  driverFeeDoc.approvedBy = actorUser._id;
  await driverFeeDoc.save();

  const expiresAt = new Date(Date.now() + Math.max(0.005, Number(expiresInMinutes) || 1440) * 60 * 1000);
  const assignment = await DriverAssignment.create({
    assignmentCode: generateCode('ASG'),
    reservationId: reservation._id,
    driverId: driver._id,
    assignedBy: actorUser._id,
    proposedFee: feeBreak.finalAmount,
    feeDetails: {
      feeType: feeBreak.feeType,
      dailyRate: feeBreak.dailyRate,
      numberOfDays: feeBreak.numberOfDays,
      additionalAllowance: feeBreak.additionalAllowance,
      overtimeFee: feeBreak.overtimeFee,
      managerAdjustment: feeBreak.managerAdjustment
    },
    assignmentStatus: 'PENDING',
    sentAt: new Date(),
    expiresAt
  });

  reservation.bookingStatus = 'DRIVER_REQUESTED';
  reservation.status = 'approved';
  reservation.driverFeePerDay = feeBreak.dailyRate;
  reservation.driverCost = feeBreak.finalAmount;
  reservation.driverFee = feeBreak.finalAmount;
  reservation.totalAmount = reservation.rentalAmount + feeBreak.finalAmount + (reservation.otherCharges || 0);
  reservation.statusTimeline.push({
    status: 'DRIVER_REQUESTED',
    label: 'Driver Request Sent',
    message: `Assignment request sent to ${driver.fullName} (Proposed fee: ₹${feeBreak.finalAmount.toLocaleString('en-IN')}).`,
    actorRole: actorUser.role,
    timestamp: new Date()
  });
  await reservation.save();

  await Payment.updateOne(
    { reservation: reservation._id },
    { $set: { driverCost: feeBreak.finalAmount, amount: reservation.totalAmount } }
  );

  await Promise.all([
    createNotification({
      recipientId: driver.user._id,
      recipientRole: 'DRIVER',
      title: 'New Trip Assignment Request',
      message: `Booking ${reservation.bookingId} (${car.name}) • Proposed Driver Fee: ₹${feeBreak.finalAmount.toLocaleString('en-IN')}.`,
      notificationType: 'DRIVER_REQUESTED',
      relatedReservationId: reservation._id
    }),
    createNotification({
      recipientId: reservation.customer,
      recipientRole: 'CUSTOMER',
      title: 'Driver Requested',
      message: `A driver request has been sent for booking ${reservation.bookingId}. Waiting for driver acceptance.`,
      notificationType: 'DRIVER_REQUESTED',
      relatedReservationId: reservation._id
    })
  ]);

  return { assignment, reservation, driverFee: driverFeeDoc };
}

async function driverAcceptAssignment({ assignmentId, driverUser }) {
  await expireStaleAssignments();

  const driver = await Driver.findOne({ user: driverUser._id }).populate('user', 'isActive name');
  if (!driver) throw new AppError('Driver profile not found.', 404);

  const assignment = await findByIdOrCode(DriverAssignment, assignmentId, 'assignmentCode');
  if (!assignment) throw new AppError('Assignment request not found.', 404);
  if (!assignment.driverId.equals(driver._id)) {
    throw new AppError('Access denied. This assignment belongs to another driver.', 403);
  }

  const now = new Date();
  if (assignment.assignmentStatus !== 'PENDING') {
    throw new AppError(`Assignment is already ${assignment.assignmentStatus}.`, 400);
  }
  if (assignment.expiresAt <= now) {
    await expireStaleAssignments();
    throw new AppError('This assignment request has expired.', 410);
  }

  const reservation = await Reservation.findById(assignment.reservationId);
  if (!reservation) throw new AppError('Associated reservation not found.', 404);

  const car = await Car.findById(reservation.car);
  if (!car || car.status === 'disabled' || car.status === 'maintenance') {
    throw new AppError('Vehicle is no longer available for this booking.', 400);
  }

  // Check overlapping confirmed/active trips for this driver (excluding current assignment hold)
  const eligibility = await checkDriverEligibility({
    driver,
    pickupDate: reservation.pickupDate,
    returnDate: reservation.returnDate,
    carType: car.type,
    reservationId: reservation._id,
    excludeAssignmentId: assignment._id
  });
  if (!eligibility.eligible) {
    throw new AppError(`Cannot accept conflicting assignment: ${eligibility.reason}`, 409);
  }

  // Check no overlapping confirmed booking on same car
  const carConflict = await Reservation.findOne({
    _id: { $ne: reservation._id },
    car: car._id,
    bookingStatus: { $in: ['CONFIRMED', 'ACTIVE', 'DRIVER_ACCEPTED'] },
    pickupDate: { $lt: reservation.returnDate },
    returnDate: { $gt: reservation.pickupDate }
  });
  if (carConflict) {
    throw new AppError(`Vehicle has a conflicting confirmed booking (${carConflict.bookingId}).`, 409);
  }

  // Atomic claim so concurrent accept calls cannot both succeed
  const claimed = await DriverAssignment.findOneAndUpdate(
    {
      _id: assignment._id,
      driverId: driver._id,
      assignmentStatus: 'PENDING',
      expiresAt: { $gt: now }
    },
    {
      $set: {
        assignmentStatus: 'ACCEPTED',
        acceptedFee: assignment.proposedFee,
        respondedAt: now
      }
    },
    { new: true }
  );
  if (!claimed) {
    throw new AppError('Assignment could not be accepted (already processed or expired).', 409);
  }

  // Agree DriverFee
  const driverFeeDoc = await DriverFee.findOneAndUpdate(
    { reservationId: reservation._id },
    {
      $set: {
        driverId: driver._id,
        finalAmount: claimed.acceptedFee,
        paymentStatus: 'AGREED',
        driverAgreed: true,
        agreedAt: now
      }
    },
    { new: true }
  );

  // Finalize Reservation: DRIVER_ACCEPTED -> CONFIRMED
  const confirmationId = reservation.confirmationId || `CONF-${reservation.bookingId.replace('RES-', '')}`;
  reservation.assignedDriver = driver._id;
  reservation.driverFee = claimed.acceptedFee;
  reservation.driverCost = claimed.acceptedFee;
  reservation.totalAmount = reservation.rentalAmount + claimed.acceptedFee + (reservation.otherCharges || 0);
  reservation.bookingStatus = 'CONFIRMED';
  reservation.status = 'approved';
  reservation.tripStatus = 'ACCEPTED';
  reservation.confirmationId = confirmationId;
  reservation.statusTimeline.push(
    {
      status: 'DRIVER_ACCEPTED',
      label: 'Driver Accepted',
      message: `${driver.fullName} accepted the assignment (Driver Fee: ₹${claimed.acceptedFee.toLocaleString('en-IN')}).`,
      actorRole: 'DRIVER',
      timestamp: now
    },
    {
      status: 'CONFIRMED',
      label: 'Booking Confirmed',
      message: `Booking finalized (${confirmationId}) with driver ${driver.fullName}.`,
      actorRole: 'SYSTEM',
      timestamp: now
    }
  );
  await reservation.save();

  await Payment.updateOne(
    { reservation: reservation._id },
    { $set: { driverCost: claimed.acceptedFee, amount: reservation.totalAmount } }
  );

  // Create or update Trip in upcoming trips
  let trip = await Trip.findOne({ reservation: reservation._id });
  if (!trip) {
    trip = new Trip({
      tripCode: generateCode('TRP'),
      reservation: reservation._id,
      assignmentId: claimed._id,
      driverFeeId: driverFeeDoc?._id || null,
      driver: driver._id,
      driverUser: driver.user._id,
      car: car._id,
      customer: reservation.customer,
      pickupLocation: reservation.pickupLocation,
      dropoffLocation: reservation.dropoffLocation,
      pickupDate: reservation.pickupDate,
      returnDate: reservation.returnDate,
      status: 'ACCEPTED',
      driverEarnings: claimed.acceptedFee,
      statusHistory: [{ status: 'ACCEPTED', timestamp: now, note: 'Driver accepted assignment request' }]
    });
  } else {
    trip.driver = driver._id;
    trip.driverUser = driver.user._id;
    trip.assignmentId = claimed._id;
    trip.driverFeeId = driverFeeDoc?._id || null;
    trip.driverEarnings = claimed.acceptedFee;
    trip.status = 'ACCEPTED';
    trip.statusHistory.push({ status: 'ACCEPTED', timestamp: now, note: 'Driver accepted assignment request' });
  }
  await trip.save();

  driver.assignedVehicle = car._id;
  await driver.save();

  // Notifications across all 4 roles
  await Promise.all([
    createNotification({
      recipientId: reservation.customer,
      recipientRole: 'CUSTOMER',
      title: 'Driver Assigned & Booking Confirmed!',
      message: `${driver.fullName} (${driver.phone}) accepted your trip. Booking ${reservation.bookingId} (${confirmationId}) is CONFIRMED. Total: ₹${reservation.totalAmount.toLocaleString('en-IN')}.`,
      notificationType: 'BOOKING_CONFIRMED',
      relatedReservationId: reservation._id
    }),
    createNotification({
      recipientId: driver.user._id,
      recipientRole: 'DRIVER',
      title: 'Assignment Confirmed',
      message: `You accepted ${reservation.bookingId} for ₹${claimed.acceptedFee.toLocaleString('en-IN')}. Added to your upcoming trips.`,
      notificationType: 'DRIVER_ACCEPTED',
      relatedReservationId: reservation._id
    }),
    notifyAdmins({
      title: 'Driver Accepted & Booking Confirmed',
      message: `${driver.fullName} accepted ${reservation.bookingId} (Fee: ₹${claimed.acceptedFee.toLocaleString('en-IN')}). Booking CONFIRMED.`,
      notificationType: 'BOOKING_CONFIRMED',
      relatedReservationId: reservation._id
    }),
    notifyManagersForCar({
      car,
      title: 'Driver Accepted & Booking Confirmed',
      message: `${driver.fullName} accepted ${reservation.bookingId}. Booking ${confirmationId} is CONFIRMED.`,
      notificationType: 'BOOKING_CONFIRMED',
      relatedReservationId: reservation._id
    })
  ]);

  return { assignment: claimed, reservation, trip, driverFee: driverFeeDoc };
}

async function driverDeclineAssignment({ assignmentId, driverUser, declineReason = '' }) {
  const driver = await Driver.findOne({ user: driverUser._id });
  if (!driver) throw new AppError('Driver profile not found.', 404);

  const assignment = await findByIdOrCode(DriverAssignment, assignmentId, 'assignmentCode');
  if (!assignment) throw new AppError('Assignment request not found.', 404);
  if (!assignment.driverId.equals(driver._id)) {
    throw new AppError('Access denied. This assignment belongs to another driver.', 403);
  }
  if (assignment.assignmentStatus !== 'PENDING') {
    throw new AppError(`Assignment is already ${assignment.assignmentStatus}.`, 400);
  }

  const now = new Date();
  const reason = (declineReason || '').trim() || 'Driver unavailable for this slot';

  assignment.assignmentStatus = 'DECLINED';
  assignment.respondedAt = now;
  assignment.declineReason = reason;
  await assignment.save();

  const reservation = await Reservation.findById(assignment.reservationId);
  const car = reservation ? await Car.findById(reservation.car) : null;

  if (reservation) {
    reservation.assignedDriver = null;
    reservation.bookingStatus = 'DRIVER_SEARCHING';
    reservation.status = 'approved';
    reservation.tripStatus = 'NONE';
    reservation.statusTimeline.push({
      status: 'DRIVER_SEARCHING',
      label: 'Driver Declined — Searching Again',
      message: `${driver.fullName} declined the request (${reason}). Returning to available driver pool.`,
      actorRole: 'DRIVER',
      timestamp: now
    });
    await reservation.save();

    await DriverFee.updateOne(
      { reservationId: reservation._id },
      { $set: { driverId: null, driverAgreed: false, paymentStatus: 'PROPOSED' } }
    );

    await Promise.all([
      notifyAdmins({
        title: 'Driver Declined Assignment',
        message: `${driver.fullName} declined ${reservation.bookingId} (${reason}). Select another free driver.`,
        notificationType: 'DRIVER_DECLINED',
        relatedReservationId: reservation._id
      }),
      notifyManagersForCar({
        car,
        title: 'Driver Declined Assignment',
        message: `${driver.fullName} declined ${reservation.bookingId}. Booking returned to DRIVER_SEARCHING.`,
        notificationType: 'DRIVER_DECLINED',
        relatedReservationId: reservation._id
      }),
      createNotification({
        recipientId: reservation.customer,
        recipientRole: 'CUSTOMER',
        title: 'Assigning Another Driver',
        message: `Our team is assigning another available driver for your booking ${reservation.bookingId}.`,
        notificationType: 'DRIVER_DECLINED',
        relatedReservationId: reservation._id
      }),
      createNotification({
        recipientId: driverUser._id,
        recipientRole: 'DRIVER',
        title: 'Assignment Declined',
        message: `You declined assignment for ${reservation.bookingId}. You are available for other trips.`,
        notificationType: 'DRIVER_DECLINED',
        relatedReservationId: reservation._id
      })
    ]);
  }

  return { assignment, reservation };
}

async function updateAssignmentFee({
  assignmentId,
  actorUser,
  feeType,
  dailyRate,
  fixedFee,
  additionalAllowance,
  overtimeFee,
  managerAdjustment,
  adjustmentNote
}) {
  const assignment = await findByIdOrCode(DriverAssignment, assignmentId, 'assignmentCode');
  if (!assignment) throw new AppError('Assignment not found.', 404);
  if (['DECLINED', 'EXPIRED', 'CANCELLED'].includes(assignment.assignmentStatus)) {
    throw new AppError(`Cannot modify fee for ${assignment.assignmentStatus} assignment.`, 400);
  }

  const reservation = await Reservation.findById(assignment.reservationId);
  const car = await Car.findById(reservation.car);
  if (actorUser.role === 'MANAGER' && !isCarInManagerScope(car, actorUser)) {
    throw new AppError('Access denied. This assignment belongs to another branch manager.', 403);
  }

  const feeBreak = calculateDriverFeeBreakdown({
    feeType: feeType || assignment.feeDetails?.feeType || 'PER_DAY',
    dailyRate: dailyRate !== undefined ? dailyRate : assignment.feeDetails?.dailyRate ?? DRIVER_DAILY_RATE,
    fixedFee: fixedFee !== undefined ? fixedFee : 0,
    days: reservation.days,
    additionalAllowance: additionalAllowance !== undefined ? additionalAllowance : assignment.feeDetails?.additionalAllowance ?? 0,
    overtimeFee: overtimeFee !== undefined ? overtimeFee : assignment.feeDetails?.overtimeFee ?? 0,
    managerAdjustment: managerAdjustment !== undefined ? managerAdjustment : assignment.feeDetails?.managerAdjustment ?? 0
  });

  const wasAccepted = assignment.assignmentStatus === 'ACCEPTED';
  const feeChanged = feeBreak.finalAmount !== assignment.proposedFee;

  assignment.proposedFee = feeBreak.finalAmount;
  assignment.feeDetails = {
    feeType: feeBreak.feeType,
    dailyRate: feeBreak.dailyRate,
    numberOfDays: feeBreak.numberOfDays,
    additionalAllowance: feeBreak.additionalAllowance,
    overtimeFee: feeBreak.overtimeFee,
    managerAdjustment: feeBreak.managerAdjustment
  };

  // CRITICAL RULE: If fee is changed after driver acceptance, require renewed driver approval!
  if (wasAccepted && feeChanged) {
    assignment.assignmentStatus = 'PENDING';
    assignment.acceptedFee = null;
    assignment.respondedAt = null;
    assignment.expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  }
  await assignment.save();

  const driverFeeDoc = await DriverFee.findOneAndUpdate(
    { reservationId: reservation._id },
    {
      $set: {
        feeType: feeBreak.feeType,
        dailyRate: feeBreak.dailyRate,
        numberOfDays: feeBreak.numberOfDays,
        baseFee: feeBreak.baseFee,
        additionalAllowance: feeBreak.additionalAllowance,
        overtimeFee: feeBreak.overtimeFee,
        managerAdjustment: feeBreak.managerAdjustment,
        finalAmount: feeBreak.finalAmount,
        adjustmentNote: adjustmentNote || '',
        approvedBy: actorUser._id,
        ...(wasAccepted && feeChanged
          ? { paymentStatus: 'REAPPROVAL_REQUIRED', driverAgreed: false, agreedAt: null }
          : {})
      }
    },
    { new: true }
  );

  reservation.driverFeePerDay = feeBreak.dailyRate;
  reservation.driverCost = feeBreak.finalAmount;
  reservation.driverFee = feeBreak.finalAmount;
  reservation.totalAmount = reservation.rentalAmount + feeBreak.finalAmount + (reservation.otherCharges || 0);

  if (wasAccepted && feeChanged) {
    reservation.bookingStatus = 'DRIVER_REQUESTED';
    reservation.assignedDriver = null;
    reservation.tripStatus = 'NONE';
    await Trip.deleteOne({ reservation: reservation._id });
    reservation.statusTimeline.push({
      status: 'DRIVER_REQUESTED',
      label: 'Driver Fee Updated — Re-Approval Required',
      message: `${actorUser.name} updated driver fee to ₹${feeBreak.finalAmount.toLocaleString('en-IN')}. Renewed driver approval requested.`,
      actorRole: actorUser.role,
      timestamp: new Date()
    });
  }
  await reservation.save();

  await Payment.updateOne(
    { reservation: reservation._id },
    { $set: { driverCost: feeBreak.finalAmount, amount: reservation.totalAmount } }
  );

  const driver = await Driver.findById(assignment.driverId);
  if (driver) {
    await createNotification({
      recipientId: driver.user,
      recipientRole: 'DRIVER',
      title: wasAccepted && feeChanged ? 'Driver Fee Updated — Approval Required' : 'Driver Fee Updated',
      message: `Driver fee for ${reservation.bookingId} updated to ₹${feeBreak.finalAmount.toLocaleString('en-IN')}. ${wasAccepted && feeChanged ? 'Please review and accept again.' : ''}`,
      notificationType: 'FEE_UPDATED',
      relatedReservationId: reservation._id
    });
  }

  return { assignment, driverFee: driverFeeDoc, reservation, reapprovalRequired: wasAccepted && feeChanged };
}

async function cancelReservationRequest({ reservationId, actorUser, cancelReason = '' }) {
  const reservation = await findByIdOrCode(Reservation, reservationId, 'bookingId');
  if (!reservation) throw new AppError('Reservation not found.', 404);

  const car = await Car.findById(reservation.car);
  if (actorUser.role === 'CUSTOMER') {
    if (!reservation.customer.equals(actorUser._id)) {
      throw new AppError('You can only cancel your own reservations.', 403);
    }
    if (['ACTIVE', 'COMPLETED', 'CANCELLED', 'REJECTED'].includes(reservation.bookingStatus)) {
      throw new AppError(`Reservations in "${reservation.bookingStatus}" status cannot be cancelled.`, 400);
    }
  } else if (actorUser.role === 'MANAGER' && !isCarInManagerScope(car, actorUser)) {
    throw new AppError('Access denied.', 403);
  }

  const reason = (cancelReason || '').trim() || 'Cancelled by user';
  reservation.bookingStatus = 'CANCELLED';
  reservation.status = 'cancelled';
  reservation.cancelReason = reason;
  reservation.cancelledAt = new Date();
  if (['Advance Paid', 'Paid'].includes(reservation.paymentStatus)) {
    reservation.paymentStatus = 'Refunded';
  }
  reservation.tripStatus = reservation.assignedDriver ? 'CANCELLED' : 'NONE';
  reservation.statusTimeline.push({
    status: 'CANCELLED',
    label: 'Booking Cancelled',
    message: `Cancelled by ${actorUser.name}: ${reason}`,
    actorRole: actorUser.role,
    timestamp: new Date()
  });
  await reservation.save();

  const activeAsgs = await DriverAssignment.find({
    reservationId: reservation._id,
    assignmentStatus: { $in: ['PENDING', 'ACCEPTED'] }
  }).populate('driverId', 'user');

  for (const asg of activeAsgs) {
    asg.assignmentStatus = 'CANCELLED';
    asg.respondedAt = new Date();
    await asg.save();
    if (asg.driverId?.user) {
      await createNotification({
        recipientId: asg.driverId.user,
        recipientRole: 'DRIVER',
        title: 'Trip Assignment Cancelled',
        message: `Booking ${reservation.bookingId} was cancelled (${reason}).`,
        notificationType: 'ASSIGNMENT_CANCELLED',
        relatedReservationId: reservation._id
      });
    }
  }

  await DriverFee.updateOne({ reservationId: reservation._id }, { $set: { paymentStatus: 'CANCELLED' } });
  await Trip.updateOne(
    { reservation: reservation._id },
    { $set: { status: 'CANCELLED' }, $push: { statusHistory: { status: 'CANCELLED', timestamp: new Date(), note: reason } } }
  );
  await Payment.updateOne(
    { reservation: reservation._id },
    { $set: { status: reservation.paymentStatus } }
  );
  await syncCarAvailabilityForCar(reservation.car);

  return reservation;
}

async function updateReservationWorkflow({ reservation, actorUser, updates }) {
  const { status, assignedDriverId, paymentStatus, cancelReason } = updates;

  if (actorUser.role === 'CUSTOMER') {
    if (status !== 'cancelled') {
      throw new AppError('Customers can only cancel eligible reservations.', 403);
    }
    return cancelReservationRequest({ reservationId: reservation._id.toString(), actorUser, cancelReason });
  }

  const car = await Car.findById(reservation.car);
  if (actorUser.role === 'MANAGER' && !isCarInManagerScope(car, actorUser)) {
    throw new AppError('Access denied. This reservation belongs to another manager.', 403);
  }

  if (assignedDriverId) {
    const result = await sendDriverAssignmentRequest({
      reservationId: reservation._id.toString(),
      driverId: assignedDriverId,
      actorUser
    });
    return result.reservation;
  }

  if (status === 'approved') {
    return approveReservationRequest({ reservationId: reservation._id.toString(), actorUser });
  }
  if (status === 'cancelled') {
    return cancelReservationRequest({ reservationId: reservation._id.toString(), actorUser, cancelReason });
  }
  if (status === 'in-progress') {
    reservation.status = 'in-progress';
    reservation.bookingStatus = 'ACTIVE';
    reservation.statusTimeline.push({
      status: 'ACTIVE',
      label: 'Rental Active',
      message: `Vehicle handed over by ${actorUser.name}.`,
      actorRole: actorUser.role,
      timestamp: new Date()
    });
    if (reservation.assignedDriver) {
      reservation.tripStatus = 'TRIP_STARTED';
      await Trip.updateOne(
        { reservation: reservation._id },
        { $set: { status: 'TRIP_STARTED' }, $push: { statusHistory: { status: 'TRIP_STARTED', timestamp: new Date(), note: 'Started by manager' } } }
      );
    }
  } else if (status === 'completed') {
    reservation.status = 'completed';
    reservation.bookingStatus = 'COMPLETED';
    reservation.paymentStatus = 'Paid';
    reservation.statusTimeline.push({
      status: 'COMPLETED',
      label: 'Trip Completed',
      message: `Rental completed and settled.`,
      actorRole: actorUser.role,
      timestamp: new Date()
    });
    if (reservation.assignedDriver) {
      reservation.tripStatus = 'TRIP_COMPLETED';
      await Trip.updateOne(
        { reservation: reservation._id },
        { $set: { status: 'TRIP_COMPLETED' }, $push: { statusHistory: { status: 'TRIP_COMPLETED', timestamp: new Date(), note: 'Completed by manager' } } }
      );
      await DriverFee.updateOne({ reservationId: reservation._id }, { $set: { paymentStatus: 'PAID' } });
    }
  }

  if (paymentStatus && ['ADMIN', 'MANAGER'].includes(actorUser.role)) {
    reservation.paymentStatus = paymentStatus;
  }

  await reservation.save();
  await Payment.updateOne(
    { reservation: reservation._id },
    {
      $set: {
        amount: reservation.totalAmount,
        driverCost: reservation.driverCost,
        status: reservation.paymentStatus,
        ...(reservation.paymentStatus === 'Paid' ? { paidAt: new Date() } : {})
      }
    }
  );
  await syncCarAvailabilityForCar(reservation.car);
  return reservation;
}

module.exports = {
  ACTIVE_BOOKING_STATUSES,
  mapBookingStatusToLegacy,
  createReservationAtomic,
  approveReservationRequest,
  rejectReservationRequest,
  sendDriverAssignmentRequest,
  driverAcceptAssignment,
  driverDeclineAssignment,
  updateAssignmentFee,
  cancelReservationRequest,
  updateReservationWorkflow,
  syncCarAvailabilityForCar
};
