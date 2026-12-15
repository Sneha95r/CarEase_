const Driver = require('../models/Driver');
const DriverAssignment = require('../models/DriverAssignment');
const Reservation = require('../models/Reservation');
const Trip = require('../models/Trip');
const { notifyAdmins, createNotification } = require('./notificationService');

function datesOverlap(aStart, aEnd, bStart, bEnd) {
  return new Date(aStart) < new Date(bEnd) && new Date(aEnd) > new Date(bStart);
}

async function expireStaleAssignments() {
  const now = new Date();
  const stale = await DriverAssignment.find({
    assignmentStatus: 'PENDING',
    expiresAt: { $lte: now }
  }).populate('driverId', 'fullName user').populate('reservationId');

  for (const asg of stale) {
    const updated = await DriverAssignment.findOneAndUpdate(
      { _id: asg._id, assignmentStatus: 'PENDING' },
      { $set: { assignmentStatus: 'EXPIRED', respondedAt: now } },
      { new: true }
    );
    if (!updated) continue;

    if (asg.reservationId && asg.reservationId.bookingStatus === 'DRIVER_REQUESTED') {
      await Reservation.updateOne(
        { _id: asg.reservationId._id, bookingStatus: 'DRIVER_REQUESTED' },
        {
          $set: { bookingStatus: 'DRIVER_SEARCHING' },
          $push: {
            statusTimeline: {
              status: 'DRIVER_SEARCHING',
              label: 'Driver Request Expired',
              message: `Request to ${asg.driverId?.fullName || 'driver'} expired. Searching for another available driver.`,
              actorRole: 'SYSTEM',
              timestamp: now
            }
          }
        }
      );

      await notifyAdmins({
        title: 'Driver Assignment Expired',
        message: `Assignment ${asg.assignmentCode} for ${asg.reservationId.bookingId} expired. Select another driver.`,
        notificationType: 'ASSIGNMENT_EXPIRED',
        relatedReservationId: asg.reservationId._id
      });
      if (asg.assignedBy) {
        await createNotification({
          recipientId: asg.assignedBy,
          recipientRole: 'MANAGER',
          title: 'Driver Assignment Expired',
          message: `Assignment ${asg.assignmentCode} for ${asg.reservationId.bookingId} expired.`,
          notificationType: 'ASSIGNMENT_EXPIRED',
          relatedReservationId: asg.reservationId._id
        });
      }
    }
  }
}

async function checkDriverEligibility({
  driver,
  pickupDate,
  returnDate,
  carType = null,
  reservationId = null,
  excludeAssignmentId = null
}) {
  await expireStaleAssignments();

  if (!driver.user || driver.user.isActive === false) {
    return { eligible: false, reason: 'Driver account is deactivated' };
  }
  if (driver.availability === 'off-duty') {
    return { eligible: false, reason: 'Driver is currently off-duty' };
  }
  if (
    carType &&
    Array.isArray(driver.eligibleCategories) &&
    driver.eligibleCategories.length > 0 &&
    !driver.eligibleCategories.includes(carType)
  ) {
    return { eligible: false, reason: `Not eligible for ${carType} category` };
  }

  // Check if driver already declined or has an active assignment for this exact reservation
  if (reservationId) {
    const sameResAsg = await DriverAssignment.find({
      reservationId,
      driverId: driver._id,
      ...(excludeAssignmentId ? { _id: { $ne: excludeAssignmentId } } : {})
    });
    if (sameResAsg.some((a) => a.assignmentStatus === 'PENDING' || a.assignmentStatus === 'ACCEPTED')) {
      return { eligible: false, reason: 'Already has an active request for this booking' };
    }
    if (sameResAsg.some((a) => a.assignmentStatus === 'DECLINED')) {
      return { eligible: false, reason: 'Driver previously declined this booking' };
    }
  }

  if (pickupDate && returnDate) {
    // 1. Overlapping active/accepted trips
    const activeTrips = await Trip.find({
      driver: driver._id,
      status: { $in: ['ASSIGNED', 'ACCEPTED', 'ON_THE_WAY', 'TRIP_STARTED'] },
      ...(reservationId ? { reservation: { $ne: reservationId } } : {})
    }).select('pickupDate returnDate tripCode');

    const overlappingTrip = activeTrips.find((t) => datesOverlap(t.pickupDate, t.returnDate, pickupDate, returnDate));
    if (overlappingTrip) {
      return { eligible: false, reason: `Occupied on overlapping trip (${overlappingTrip.tripCode})` };
    }

    // 2. Overlapping confirmed/accepted reservations
    const activeRes = await Reservation.find({
      assignedDriver: driver._id,
      bookingStatus: { $in: ['DRIVER_ACCEPTED', 'CONFIRMED', 'ACTIVE'] },
      ...(reservationId ? { _id: { $ne: reservationId } } : {})
    }).select('pickupDate returnDate bookingId');

    const overlappingRes = activeRes.find((r) => datesOverlap(r.pickupDate, r.returnDate, pickupDate, returnDate));
    if (overlappingRes) {
      return { eligible: false, reason: `Assigned to overlapping booking (${overlappingRes.bookingId})` };
    }

    // 3. Overlapping PENDING assignment requests (temporary hold until accepted/declined/expired)
    const now = new Date();
    const pendingAsgs = await DriverAssignment.find({
      driverId: driver._id,
      assignmentStatus: 'PENDING',
      expiresAt: { $gt: now },
      ...(excludeAssignmentId ? { _id: { $ne: excludeAssignmentId } } : {})
    }).populate('reservationId', 'pickupDate returnDate bookingId');

    const overlappingPending = pendingAsgs.find(
      (a) => a.reservationId && datesOverlap(a.reservationId.pickupDate, a.reservationId.returnDate, pickupDate, returnDate)
    );
    if (overlappingPending) {
      return {
        eligible: false,
        reason: `Pending assignment hold (${overlappingPending.reservationId.bookingId})`
      };
    }
  }

  return { eligible: true, reason: 'Available' };
}

async function getDriversAvailability({ pickupDate, returnDate, carType = null, reservationId = null, user = null }) {
  await expireStaleAssignments();

  const driverFilter = {};
  if (user && user.role === 'MANAGER') {
    const clauses = [{ assignedManager: user._id }];
    if (user.assignedCity && user.assignedCity.trim()) {
      clauses.push({ city: new RegExp(`^${user.assignedCity.trim()}$`, 'i') });
    }
    driverFilter.$or = clauses;
  }

  const drivers = await Driver.find(driverFilter)
    .populate('user', 'userId isActive')
    .populate('assignedVehicle', 'carCode name registrationNumber type city')
    .sort({ rating: -1, driverCode: 1 });

  const availableDrivers = [];
  const occupiedDrivers = [];

  for (const driver of drivers) {
    const check = await checkDriverEligibility({
      driver,
      pickupDate,
      returnDate,
      carType,
      reservationId
    });
    const dto = {
      _id: driver._id,
      driverCode: driver.driverCode,
      fullName: driver.fullName,
      email: driver.email,
      phone: driver.phone,
      city: driver.city,
      experience: driver.experience,
      experienceYears: driver.experienceYears,
      rating: driver.rating,
      availability: driver.availability,
      profilePhoto: driver.profilePhoto,
      eligibleCategories: driver.eligibleCategories,
      expectedDailyRate: driver.expectedDailyRate || 1200,
      assignedVehicle: driver.assignedVehicle,
      eligibilityReason: check.reason
    };

    if (check.eligible) {
      availableDrivers.push(dto);
    } else {
      occupiedDrivers.push(dto);
    }
  }

  return { availableDrivers, occupiedDrivers };
}

module.exports = {
  datesOverlap,
  expireStaleAssignments,
  checkDriverEligibility,
  getDriversAvailability
};
