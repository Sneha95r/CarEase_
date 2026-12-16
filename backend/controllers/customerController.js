const User = require('../models/User');
const Car = require('../models/Car');
const Reservation = require('../models/Reservation');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { findByIdOrCode, generateCode } = require('../utils/lookup');
const { getManagerCarIds } = require('../services/managerScopeService');

exports.getCustomers = asyncHandler(async (req, res) => {
  let customers = [];

  if (req.user.role === 'ADMIN') {
    customers = await User.find({ role: 'CUSTOMER' }).sort({ createdAt: -1 });
  } else {
    const carIds = await getManagerCarIds(req.user);
    const reservations = await Reservation.find({
      car: { $in: carIds }
    }).select('customer');

    const custIds = reservations.map((r) => r.customer);
    customers = await User.find({
      role: 'CUSTOMER',
      $or: [{ _id: { $in: custIds } }, { createdByManager: req.user._id }]
    }).sort({ createdAt: -1 });
  }

  // Compute totalBookings per customer
  const bookingCounts = await Reservation.aggregate([
    { $match: { customer: { $in: customers.map((c) => c._id) } } },
    { $group: { _id: '$customer', count: { $sum: 1 } } }
  ]);
  const countMap = new Map(bookingCounts.map((b) => [b._id.toString(), b.count]));

  const payload = customers.map((c) => ({
    ...c.toSafeObject(),
    totalBookings: countMap.get(c._id.toString()) || 0
  }));

  res.json({ success: true, customers: payload });
});

exports.createCustomer = asyncHandler(async (req, res) => {
  const { name, email, phone, licenseNo, membership, city, address } = req.body;
  if (!name || !email || !phone) {
    throw new AppError('Name, email, and phone are required.', 400);
  }

  const existing = await User.findOne({ email: String(email).toLowerCase() });
  if (existing) {
    throw new AppError('A user with this email already exists.', 409);
  }

  const user = await User.create({
    userId: generateCode('CUST'),
    name: name.trim(),
    email: String(email).toLowerCase().trim(),
    password: req.body.password || 'Customer@123',
    role: 'CUSTOMER',
    phone: phone.trim(),
    licenseNo: (licenseNo || '').trim(),
    membership: membership || 'Silver',
    city: city || req.user.city || 'Kolkata',
    address: address || '',
    createdByManager: req.user.role === 'MANAGER' ? req.user._id : null,
    isActive: true
  });

  res.status(201).json({
    success: true,
    message: 'Customer registered successfully.',
    customer: { ...user.toSafeObject(), totalBookings: 0 }
  });
});

exports.updateCustomer = asyncHandler(async (req, res) => {
  const customer = await findByIdOrCode(User, req.params.id, 'userId');
  if (!customer || customer.role !== 'CUSTOMER') {
    throw new AppError('Customer not found.', 404);
  }

  const updatable = ['name', 'email', 'phone', 'licenseNo', 'membership', 'city', 'address'];
  for (const field of updatable) {
    if (req.body[field] !== undefined) {
      customer[field] = req.body[field];
    }
  }
  await customer.save();

  const totalBookings = await Reservation.countDocuments({ customer: customer._id });
  res.json({
    success: true,
    message: 'Customer details updated.',
    customer: { ...customer.toSafeObject(), totalBookings }
  });
});
