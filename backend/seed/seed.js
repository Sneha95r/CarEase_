const { connectDB } = require('../config/db');
const User = require('../models/User');
const Car = require('../models/Car');
const Driver = require('../models/Driver');
const Reservation = require('../models/Reservation');
const DriverAssignment = require('../models/DriverAssignment');
const DriverFee = require('../models/DriverFee');
const Notification = require('../models/Notification');
const Trip = require('../models/Trip');
const Payment = require('../models/Payment');
const Feedback = require('../models/Feedback');
const { calculateDays, calculateItemizedPricing, calculateDriverFeeBreakdown } = require('../utils/pricing');
const {
  USERS_SEED,
  CARS_SEED,
  DRIVERS_SEED,
  buildReservationsSeed,
  FEEDBACK_SEED
} = require('./seedData');

function mapLegacyToBookingStatus(status, driverOption, tripStatus) {
  if (status === 'pending') return 'REQUESTED';
  if (status === 'approved') {
    if (driverOption === 'Assigned Driver') {
      if (tripStatus === 'ACCEPTED' || tripStatus === 'ON_THE_WAY') return 'CONFIRMED';
      return 'DRIVER_REQUESTED';
    }
    return 'CONFIRMED';
  }
  if (status === 'in-progress') return 'ACTIVE';
  if (status === 'completed') return 'COMPLETED';
  if (status === 'cancelled') return 'CANCELLED';
  return 'REQUESTED';
}

async function seedDatabase({ closeConnection = true } = {}) {
  await connectDB();

  console.log('Clearing existing collections in carease_db...');
  await Promise.all([
    Notification.deleteMany({}),
    DriverAssignment.deleteMany({}),
    DriverFee.deleteMany({}),
    Feedback.deleteMany({}),
    Payment.deleteMany({}),
    Trip.deleteMany({}),
    Reservation.deleteMany({}),
    Driver.deleteMany({}),
    Car.deleteMany({}),
    User.deleteMany({})
  ]);

  console.log('Seeding users (1 ADMIN, 3 MANAGERS, 10 CUSTOMERS, 5 DRIVERS)...');
  const usersByEmail = new Map();
  for (const u of USERS_SEED) {
    const created = await User.create(u);
    usersByEmail.set(created.email, created);
  }

  console.log('Seeding 22 Indian vehicles...');
  const carsByCode = new Map();
  for (const c of CARS_SEED) {
    const manager = usersByEmail.get(c.managerEmail);
    const { managerEmail, ...carPayload } = c;
    const createdCar = await Car.create({
      ...carPayload,
      assignedManager: manager._id
    });
    carsByCode.set(createdCar.carCode, createdCar);
  }

  console.log('Seeding 5 driver profiles...');
  const driversByCode = new Map();
  for (const d of DRIVERS_SEED) {
    const user = usersByEmail.get(d.userEmail);
    const assignedVehicle = d.assignedCarCode ? carsByCode.get(d.assignedCarCode) : null;
    const manager = d.managerEmail ? usersByEmail.get(d.managerEmail) : null;

    const createdDriver = await Driver.create({
      driverCode: d.driverCode,
      user: user._id,
      fullName: user.name,
      email: user.email,
      phone: user.phone,
      licenseNumber: user.licenseNo,
      licenseExpiry: new Date(d.licenseExpiry),
      address: user.address,
      city: user.city,
      experienceYears: d.experienceYears,
      experience: d.experience,
      assignedVehicle: assignedVehicle ? assignedVehicle._id : null,
      assignedManager: manager ? manager._id : null,
      availability: d.availability,
      rating: d.rating,
      totalTrips: d.totalTrips,
      totalEarnings: d.totalEarnings,
      expectedDailyRate: d.expectedDailyRate || 1200,
      profilePhoto: d.profilePhoto || ''
    });
    driversByCode.set(createdDriver.driverCode, createdDriver);
  }

  console.log('Seeding 26 reservations, driver assignments, driver fees, trips, and payments...');
  const reservationsSeed = buildReservationsSeed();
  const reservationsByBookingId = new Map();
  const adminUser = usersByEmail.get('admin@carease.in');
  let tripCounter = 1001;
  let paymentCounter = 9001;
  let assignCounter = 4001;
  let feeCounter = 6001;

  for (const r of reservationsSeed) {
    const customer = usersByEmail.get(r.customerEmail);
    const car = carsByCode.get(r.carCode);
    const driver = r.driverCode ? driversByCode.get(r.driverCode) : null;

    const days = calculateDays(r.pickupDate, r.returnDate);
    const driverRequired = r.driverOption === 'Assigned Driver';
    const driverRate = driver ? driver.expectedDailyRate : 1200;
    const pricing = calculateItemizedPricing({
      dailyRate: car.dailyRate,
      days,
      fuelType: car.fuel,
      mileage: car.mileage,
      estimatedKm: r.estimatedKm,
      driverOption: r.driverOption,
      driverRequired,
      driverDailyRate: driverRate
    });

    const bookingStatus = mapLegacyToBookingStatus(r.status, r.driverOption, r.tripStatus);
    const isConfirmedOrDone = ['CONFIRMED', 'ACTIVE', 'COMPLETED'].includes(bookingStatus);
    const confirmationId = isConfirmedOrDone ? `CONF-${r.bookingId.replace('RES-', '')}` : '';

    const timeline = [
      {
        status: 'REQUESTED',
        label: 'Request Received',
        message: `${customer.name} submitted a booking request for ${car.name}.`,
        actorRole: 'CUSTOMER',
        timestamp: new Date()
      }
    ];
    if (bookingStatus !== 'REQUESTED' && bookingStatus !== 'CANCELLED') {
      timeline.push({
        status: 'APPROVED',
        label: 'Request Approved',
        message: 'Manager approved the booking request.',
        actorRole: 'MANAGER',
        timestamp: new Date()
      });
    }
    if (driver && bookingStatus === 'DRIVER_REQUESTED') {
      timeline.push({
        status: 'DRIVER_REQUESTED',
        label: 'Driver Request Sent',
        message: `Assignment request sent to ${driver.fullName}.`,
        actorRole: 'MANAGER',
        timestamp: new Date()
      });
    }
    if (isConfirmedOrDone) {
      if (driver) {
        timeline.push({
          status: 'DRIVER_ACCEPTED',
          label: 'Driver Accepted',
          message: `${driver.fullName} accepted the assignment at ₹${pricing.driverFee.toLocaleString('en-IN')}.`,
          actorRole: 'DRIVER',
          timestamp: new Date()
        });
      }
      timeline.push({
        status: 'CONFIRMED',
        label: 'Booking Confirmed',
        message: `Booking finalized (${confirmationId}).`,
        actorRole: 'SYSTEM',
        timestamp: new Date()
      });
    }
    if (bookingStatus === 'COMPLETED') {
      timeline.push({
        status: 'COMPLETED',
        label: 'Trip Completed',
        message: 'Rental journey completed.',
        actorRole: driver ? 'DRIVER' : 'MANAGER',
        timestamp: new Date()
      });
    }
    if (bookingStatus === 'CANCELLED') {
      timeline.push({
        status: 'CANCELLED',
        label: 'Cancelled',
        message: r.cancelReason || 'Booking cancelled.',
        actorRole: 'CUSTOMER',
        timestamp: new Date()
      });
    }

    const reservation = await Reservation.create({
      bookingId: r.bookingId,
      confirmationId,
      customer: customer._id,
      car: car._id,
      managerId: car.assignedManager,
      bookingDetails: {
        customerName: customer.name,
        customerEmail: customer.email,
        customerPhone: customer.phone,
        carName: car.name,
        specialInstructions: r.notes || ''
      },
      pickupLocation: r.pickupLocation,
      dropoffLocation: r.dropoffLocation,
      pickupDate: new Date(r.pickupDate),
      returnDate: new Date(r.returnDate),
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
      rentalType: driverRequired ? 'DRIVER_ASSISTED' : 'SELF_DRIVE',
      driverOption: r.driverOption,
      driverRequired,
      assignedDriver: isConfirmedOrDone && driver ? driver._id : null,
      driverFeePerDay: pricing.driverFeePerDay,
      driverCost: pricing.driverCost,
      driverFee: pricing.driverFee,
      totalAmount: pricing.totalAmount,
      paymentStatus: r.paymentStatus,
      bookingStatus,
      status: r.status,
      tripStatus: r.tripStatus || 'NONE',
      notes: r.notes || '',
      cancelReason: r.cancelReason || '',
      cancelledAt: r.status === 'cancelled' ? new Date() : null,
      reviewed: Boolean(r.reviewed),
      statusTimeline: timeline
    });

    reservationsByBookingId.set(reservation.bookingId, reservation);

    await Payment.create({
      paymentCode: `PAY-${paymentCounter++}`,
      reservation: reservation._id,
      customer: customer._id,
      amount: pricing.totalAmount,
      baseCarFee: pricing.baseCarFee,
      fuelCost: pricing.fuelCost,
      driverCost: pricing.driverCost,
      method: r.paymentMethod || 'UPI',
      status: r.paymentStatus,
      transactionRef: r.paymentStatus === 'Paid' || r.paymentStatus === 'Advance Paid'
        ? `TXN-IN-${Math.floor(100000 + Math.random() * 900000)}`
        : '',
      paidAt: r.paymentStatus === 'Paid' || r.paymentStatus === 'Advance Paid' ? new Date() : null
    });

    let driverFeeDoc = null;
    if (driverRequired) {
      const feeBreak = calculateDriverFeeBreakdown({
        feeType: 'PER_DAY',
        dailyRate: driverRate,
        days
      });
      driverFeeDoc = await DriverFee.create({
        feeCode: `FEE-${feeCounter++}`,
        reservationId: reservation._id,
        driverId: driver ? driver._id : null,
        feeType: 'PER_DAY',
        dailyRate: feeBreak.dailyRate,
        numberOfDays: feeBreak.numberOfDays,
        baseFee: feeBreak.baseFee,
        additionalAllowance: 0,
        overtimeFee: 0,
        managerAdjustment: 0,
        finalAmount: feeBreak.finalAmount,
        currency: 'INR',
        paymentStatus: r.status === 'completed' ? 'PAID' : isConfirmedOrDone ? 'AGREED' : r.status === 'cancelled' ? 'CANCELLED' : 'PROPOSED',
        driverAgreed: isConfirmedOrDone,
        agreedAt: isConfirmedOrDone ? new Date() : null,
        approvedBy: car.assignedManager
      });
    }

    let assignmentDoc = null;
    if (driver && r.status !== 'cancelled') {
      const asgStatus = isConfirmedOrDone ? 'ACCEPTED' : bookingStatus === 'DRIVER_REQUESTED' ? 'PENDING' : 'CANCELLED';
      if (asgStatus !== 'CANCELLED') {
        assignmentDoc = await DriverAssignment.create({
          assignmentCode: `ASG-${assignCounter++}`,
          reservationId: reservation._id,
          driverId: driver._id,
          assignedBy: car.assignedManager || adminUser._id,
          proposedFee: pricing.driverFee,
          acceptedFee: asgStatus === 'ACCEPTED' ? pricing.driverFee : null,
          feeDetails: {
            feeType: 'PER_DAY',
            dailyRate: driverRate,
            numberOfDays: days,
            additionalAllowance: 0,
            overtimeFee: 0,
            managerAdjustment: 0
          },
          assignmentStatus: asgStatus,
          sentAt: new Date(),
          respondedAt: asgStatus === 'ACCEPTED' ? new Date() : null,
          expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000)
        });
      }
    }

    if (driver && isConfirmedOrDone && r.tripStatus && r.tripStatus !== 'NONE') {
      await Trip.create({
        tripCode: `TRP-${tripCounter++}`,
        reservation: reservation._id,
        assignmentId: assignmentDoc ? assignmentDoc._id : null,
        driverFeeId: driverFeeDoc ? driverFeeDoc._id : null,
        driver: driver._id,
        driverUser: driver.user,
        car: car._id,
        customer: customer._id,
        pickupLocation: reservation.pickupLocation,
        dropoffLocation: reservation.dropoffLocation,
        pickupDate: reservation.pickupDate,
        returnDate: reservation.returnDate,
        status: r.tripStatus,
        driverEarnings: pricing.driverFee,
        statusHistory: [
          {
            status: r.tripStatus,
            timestamp: new Date(),
            note: 'Seeded demo trip state'
          }
        ]
      });
    }
  }

  console.log('Seeding initial notifications...');
  const pendingRes = reservationsByBookingId.get('RES-8042');
  const requestedDriverRes = reservationsByBookingId.get('RES-8041');
  const snehaMgr = usersByEmail.get('manager@carease.in');
  const demoCustomer = usersByEmail.get('customer@carease.in');
  const demoDriver = usersByEmail.get('driver@carease.in');

  if (pendingRes && snehaMgr && adminUser) {
    await Notification.insertMany([
      {
        recipientId: snehaMgr._id,
        recipientRole: 'MANAGER',
        title: 'New Customer Booking Request',
        message: `${demoCustomer.name} requested Tata Nexon XZ+ Lux (${pendingRes.bookingId}).`,
        notificationType: 'BOOKING_REQUESTED',
        relatedReservationId: pendingRes._id
      },
      {
        recipientId: adminUser._id,
        recipientRole: 'ADMIN',
        title: 'New Customer Booking Request',
        message: `${demoCustomer.name} requested Tata Nexon XZ+ Lux (${pendingRes.bookingId}).`,
        notificationType: 'BOOKING_REQUESTED',
        relatedReservationId: pendingRes._id
      },
      {
        recipientId: demoDriver._id,
        recipientRole: 'DRIVER',
        title: 'New Trip Assignment Request',
        message: `You have a driver assignment request for ${requestedDriverRes.bookingId} (Proposed fee: ₹${requestedDriverRes.driverFee}).`,
        notificationType: 'DRIVER_REQUESTED',
        relatedReservationId: requestedDriverRes._id
      }
    ]);
  }

  console.log('Seeding customer feedback...');
  for (const f of FEEDBACK_SEED) {
    const reservation = reservationsByBookingId.get(f.bookingId);
    const responder = f.managerEmail ? usersByEmail.get(f.managerEmail) : null;
    await Feedback.create({
      feedbackCode: f.feedbackCode,
      reservation: reservation._id,
      customer: reservation.customer,
      car: reservation.car,
      rating: f.rating,
      category: f.category,
      comment: f.comment,
      managerResponse: f.managerResponse || '',
      respondedBy: responder ? responder._id : null,
      respondedAt: responder ? new Date() : null
    });
  }

  console.log('Database seeding completed successfully!');
  if (closeConnection) {
    const mongoose = require('mongoose');
    await mongoose.connection.close();
  }
}

if (require.main === module) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
