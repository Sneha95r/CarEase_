const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const Driver = require('../models/Driver');
const Reservation = require('../models/Reservation');
const Feedback = require('../models/Feedback');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { ROLE_PORTALS } = require('../middleware/authMiddleware');
const { generateCode } = require('../utils/lookup');

function signToken(user) {
  return jwt.sign({ id: user._id.toString(), role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn
  });
}

function setAuthCookie(res, token) {
  res.cookie(env.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    maxAge: 24 * 60 * 60 * 1000,
    path: '/'
  });
}

exports.register = asyncHandler(async (req, res) => {
  const { name, email, password, phone, address, city, state, licenseNo, role, experienceYears } = req.body;
  const userRole = role || 'CUSTOMER';

  const existing = await User.findOne({ email });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const prefixMap = { ADMIN: 'ADM', MANAGER: 'MGR', CUSTOMER: 'CUST', DRIVER: 'DRV' };
  const userCode = generateCode(prefixMap[userRole] || 'CUST');
  const resolvedCity = (city || 'Kolkata').trim();

  const user = await User.create({
    userId: userCode,
    name,
    email,
    password,
    role: userRole,
    phone,
    address: (address || '').trim(),
    city: resolvedCity,
    state: (state || 'West Bengal').trim(),
    licenseNo: (licenseNo || '').trim(),
    membership: userRole === 'CUSTOMER' ? 'Silver' : 'Platinum',
    assignedCity: userRole === 'MANAGER' ? resolvedCity : '',
    isActive: true
  });

  if (userRole === 'DRIVER') {
    const expYears = Math.max(1, parseInt(experienceYears, 10) || 2);
    await Driver.create({
      driverCode: userCode,
      user: user._id,
      fullName: user.name,
      email: user.email,
      phone: user.phone,
      licenseNumber: (licenseNo || `CDL-IN-${Math.floor(100000 + Math.random() * 900000)}`).toUpperCase(),
      licenseExpiry: new Date('2030-12-31'),
      address: user.address || `${resolvedCity}, India`,
      city: resolvedCity,
      experienceYears: expYears,
      experience: `${expYears} Year${expYears !== 1 ? 's' : ''}`,
      availability: 'active'
    });
  }

  const token = signToken(user);
  setAuthCookie(res, token);

  res.status(201).json({
    success: true,
    message: `${userRole} registration successful.`,
    redirectTo: ROLE_PORTALS[user.role],
    user: user.toSafeObject()
  });
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password, role } = req.body;

  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password.', 401);
  }

  if (!user.isActive) {
    throw new AppError('This account has been deactivated by an administrator.', 403);
  }

  // Strict backend role verification against selected role
  if (user.role !== role) {
    throw new AppError(
      `Role mismatch: this account is not authorized as ${role}. Please select your assigned role.`,
      403
    );
  }

  const token = signToken(user);
  setAuthCookie(res, token);

  res.json({
    success: true,
    message: `Welcome back, ${user.name}!`,
    redirectTo: ROLE_PORTALS[user.role],
    user: user.toSafeObject()
  });
});

exports.logout = asyncHandler(async (_req, res) => {
  res.clearCookie(env.cookieName, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/'
  });
  res.json({ success: true, message: 'Logged out successfully.' });
});

exports.me = asyncHandler(async (req, res) => {
  const safeUser = req.user.toSafeObject();
  let extra = {};

  if (req.user.role === 'DRIVER') {
    const driver = await Driver.findOne({ user: req.user._id }).populate('assignedVehicle');
    extra.driverProfile = driver;
  } else if (req.user.role === 'CUSTOMER') {
    const [totalBookings, completedBookings, feedbackCount] = await Promise.all([
      Reservation.countDocuments({ customer: req.user._id }),
      Reservation.countDocuments({ customer: req.user._id, status: 'completed' }),
      Feedback.countDocuments({ customer: req.user._id })
    ]);
    extra.stats = { totalBookings, completedBookings, feedbackCount };
  }

  res.json({
    success: true,
    user: { ...safeUser, ...extra }
  });
});

exports.updateMe = asyncHandler(async (req, res) => {
  const allowedFields = ['name', 'phone', 'address', 'city', 'state', 'licenseNo'];
  const updates = {};
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      updates[field] = typeof req.body[field] === 'string' ? req.body[field].trim() : req.body[field];
    }
  }

  const updated = await User.findByIdAndUpdate(req.user._id, updates, {
    new: true,
    runValidators: true
  });

  if (updated.role === 'DRIVER') {
    await Driver.updateOne(
      { user: updated._id },
      {
        $set: {
          fullName: updated.name,
          phone: updated.phone,
          address: updated.address,
          city: updated.city,
          licenseNumber: updated.licenseNo || undefined
        }
      }
    );
  }

  res.json({
    success: true,
    message: 'Profile updated successfully.',
    user: updated.toSafeObject()
  });
});
