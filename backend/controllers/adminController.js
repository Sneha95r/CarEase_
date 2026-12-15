const User = require('../models/User');
const Car = require('../models/Car');
const Driver = require('../models/Driver');
const Reservation = require('../models/Reservation');
const Trip = require('../models/Trip');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { findByIdOrCode, generateCode } = require('../utils/lookup');

exports.getDashboard = asyncHandler(async (_req, res) => {
  const [
    totalUsers,
    totalManagers,
    totalCustomers,
    totalDrivers,
    totalVehicles,
    availableVehicles,
    totalReservations,
    pendingReservations,
    activeTrips,
    reservations,
    cars
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: 'MANAGER' }),
    User.countDocuments({ role: 'CUSTOMER' }),
    User.countDocuments({ role: 'DRIVER' }),
    Car.countDocuments(),
    Car.countDocuments({ status: 'available' }),
    Reservation.countDocuments(),
    Reservation.countDocuments({ status: 'pending' }),
    Trip.countDocuments({ status: { $in: ['ACCEPTED', 'ON_THE_WAY', 'TRIP_STARTED'] } }),
    Reservation.find().populate('customer', 'name email').populate('car', 'name carCode type').sort({ createdAt: -1 }),
    Car.find().select('status type')
  ]);

  const totalRevenue = reservations.reduce(
    (sum, r) => sum + (r.status !== 'cancelled' ? r.totalAmount || 0 : 0),
    0
  );

  const fleetStatus = {
    available: cars.filter((c) => c.status === 'available').length,
    rented: cars.filter((c) => c.status === 'rented').length,
    maintenance: cars.filter((c) => c.status === 'maintenance').length,
    disabled: cars.filter((c) => c.status === 'disabled').length
  };

  const reservationsByStatus = {
    pending: reservations.filter((r) => r.status === 'pending').length,
    approved: reservations.filter((r) => r.status === 'approved').length,
    inProgress: reservations.filter((r) => r.status === 'in-progress').length,
    completed: reservations.filter((r) => r.status === 'completed').length,
    cancelled: reservations.filter((r) => r.status === 'cancelled').length
  };

  res.json({
    success: true,
    stats: {
      totalUsers,
      totalManagers,
      totalCustomers,
      totalDrivers,
      totalVehicles,
      availableVehicles,
      totalReservations,
      pendingReservations,
      activeTrips,
      totalRevenue
    },
    fleetStatus,
    reservationsByStatus,
    recentReservations: reservations.slice(0, 8)
  });
});

exports.getUsers = asyncHandler(async (req, res) => {
  const { role, search, active } = req.query;
  const filter = {};
  if (role && role !== 'all') filter.role = role.toUpperCase();
  if (active === 'true' || active === 'false') filter.isActive = active === 'true';
  if (search) {
    const regex = new RegExp(search.trim(), 'i');
    filter.$or = [{ name: regex }, { email: regex }, { userId: regex }, { city: regex }];
  }

  const users = await User.find(filter).sort({ createdAt: -1 });
  res.json({ success: true, users: users.map((u) => u.toSafeObject()) });
});

exports.createUser = asyncHandler(async (req, res) => {
  const { name, email, password, role, phone, address, city, state, licenseNo, membership } = req.body;
  const normalizedRole = String(role || 'CUSTOMER').toUpperCase();
  if (!['ADMIN', 'MANAGER', 'CUSTOMER', 'DRIVER'].includes(normalizedRole)) {
    throw new AppError('Invalid role specified.', 400);
  }

  const prefixMap = { ADMIN: 'ADM', MANAGER: 'MGR', CUSTOMER: 'CUST', DRIVER: 'DRV' };
  const user = await User.create({
    userId: generateCode(prefixMap[normalizedRole]),
    name,
    email: String(email).toLowerCase(),
    password: password || 'Carease@123',
    role: normalizedRole,
    phone,
    address: address || '',
    city: city || 'Kolkata',
    state: state || 'West Bengal',
    licenseNo: licenseNo || '',
    membership: membership || 'Silver',
    assignedCity: normalizedRole === 'MANAGER' ? city || 'Kolkata' : '',
    isActive: true
  });

  if (normalizedRole === 'DRIVER') {
    await Driver.create({
      driverCode: user.userId,
      user: user._id,
      fullName: user.name,
      email: user.email,
      phone: user.phone,
      licenseNumber: user.licenseNo || `CDL-IN-${Math.floor(100000 + Math.random() * 900000)}`,
      licenseExpiry: new Date('2030-12-31'),
      address: user.address || `${user.city}, India`,
      city: user.city,
      experienceYears: 3,
      experience: '3 Years',
      availability: 'active'
    });
  }

  res.status(201).json({ success: true, user: user.toSafeObject() });
});

exports.toggleUserStatus = asyncHandler(async (req, res) => {
  const user = await findByIdOrCode(User, req.params.id, 'userId');
  if (!user) {
    throw new AppError('User not found.', 404);
  }
  if (user._id.equals(req.user._id)) {
    throw new AppError('You cannot deactivate your own active administrator account.', 400);
  }

  const nextActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : !user.isActive;
  user.isActive = nextActive;
  await user.save();

  res.json({
    success: true,
    message: `Account ${user.name} ${user.isActive ? 'activated' : 'deactivated'}.`,
    user: user.toSafeObject()
  });
});

exports.getManagers = asyncHandler(async (_req, res) => {
  const managers = await User.find({ role: 'MANAGER' }).sort({ createdAt: 1 });
  const cars = await Car.find().select('assignedManager status');
  const reservations = await Reservation.find().populate('car', 'assignedManager').select('car totalAmount status');

  const enriched = managers.map((m) => {
    const mCars = cars.filter((c) => c.assignedManager && c.assignedManager.equals(m._id));
    const mRes = reservations.filter((r) => r.car && r.car.assignedManager && r.car.assignedManager.equals(m._id));
    const revenue = mRes.reduce((s, r) => s + (r.status !== 'cancelled' ? r.totalAmount || 0 : 0), 0);
    return {
      ...m.toSafeObject(),
      vehicleCount: mCars.length,
      reservationCount: mRes.length,
      revenue
    };
  });

  res.json({ success: true, managers: enriched });
});

exports.getDrivers = asyncHandler(async (_req, res) => {
  const drivers = await Driver.find()
    .populate('user', 'userId isActive')
    .populate('assignedVehicle', 'carCode name registrationNumber city')
    .populate('assignedManager', 'name email city')
    .sort({ driverCode: 1 });

  res.json({ success: true, drivers });
});

exports.getReservations = asyncHandler(async (_req, res) => {
  const reservations = await Reservation.find()
    .populate('customer', 'userId name email phone membership')
    .populate('car', 'carCode name brand type registrationNumber city assignedManager')
    .populate('assignedDriver', 'driverCode fullName phone')
    .sort({ createdAt: -1 });

  res.json({ success: true, reservations });
});
