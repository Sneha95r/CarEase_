const Car = require('../models/Car');
const Reservation = require('../models/Reservation');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { findByIdOrCode, generateCode } = require('../utils/lookup');
const { getManagerCarFilter, isCarInManagerScope } = require('../services/managerScopeService');

exports.getCars = asyncHandler(async (req, res) => {
  const { status, type, fuel, city, search, minPrice, maxPrice } = req.query;
  const clauses = [];

  if (req.user.role === 'MANAGER') {
    clauses.push(await getManagerCarFilter(req.user));
  }

  const extra = {};
  if (status && status !== 'all') extra.status = status;
  if (type && type !== 'all') extra.type = type;
  if (fuel && fuel !== 'all') extra.fuel = fuel;
  if (city && city !== 'all') extra.city = new RegExp(`^${city.trim()}$`, 'i');

  if (minPrice !== undefined || maxPrice !== undefined) {
    extra.dailyRate = {};
    if (minPrice !== undefined) extra.dailyRate.$gte = Number(minPrice);
    if (maxPrice !== undefined) extra.dailyRate.$lte = Number(maxPrice);
  }

  if (search) {
    const regex = new RegExp(search.trim(), 'i');
    clauses.push({
      $or: [
        { name: regex },
        { brand: regex },
        { model: regex },
        { registrationNumber: regex },
        { city: regex },
        { carCode: regex }
      ]
    });
  }

  if (Object.keys(extra).length > 0) clauses.push(extra);
  const filter = clauses.length > 1 ? { $and: clauses } : clauses[0] || {};

  const cars = await Car.find(filter)
    .populate('assignedManager', 'userId name email city')
    .sort({ carCode: 1 });

  res.json({ success: true, cars });
});

exports.getCarById = asyncHandler(async (req, res) => {
  const car = await findByIdOrCode(Car, req.params.id, 'carCode');
  if (!car) {
    throw new AppError('Vehicle not found.', 404);
  }
  if (req.user.role === 'MANAGER' && !isCarInManagerScope(car, req.user)) {
    throw new AppError('Access denied. This vehicle is managed by another manager.', 403);
  }
  await car.populate('assignedManager', 'userId name email city');
  res.json({ success: true, car });
});

exports.createCar = asyncHandler(async (req, res) => {
  const body = req.body;
  let assignedManagerId = req.user._id;

  if (req.user.role === 'ADMIN') {
    if (body.assignedManager) {
      const mgr = await findByIdOrCode(User, body.assignedManager, 'userId');
      if (!mgr || mgr.role !== 'MANAGER') {
        throw new AppError('Assigned manager must be a valid MANAGER user.', 400);
      }
      assignedManagerId = mgr._id;
    } else {
      const defaultMgr = await User.findOne({ role: 'MANAGER' });
      if (defaultMgr) assignedManagerId = defaultMgr._id;
    }
  }

  const car = await Car.create({
    carCode: generateCode('CAR'),
    name: body.name,
    brand: body.brand,
    model: body.model || body.name,
    type: body.type,
    year: Number(body.year),
    registrationNumber: String(body.registrationNumber || body.licensePlate).toUpperCase(),
    fuel: body.fuel,
    transmission: body.transmission || 'Automatic',
    seats: Number(body.seats),
    mileage: Number(body.mileage),
    dailyRate: Number(body.dailyRate),
    city: body.city || req.user.city || 'Kolkata',
    state: body.state || req.user.state || 'West Bengal',
    image:
      body.image ||
      'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80',
    features: Array.isArray(body.features)
      ? body.features
      : ['Air Conditioning', 'GPS Navigation', 'ABS & Airbags'],
    status: body.status || 'available',
    assignedManager: assignedManagerId
  });

  await car.populate('assignedManager', 'userId name email city');
  res.status(201).json({ success: true, message: 'Vehicle added successfully.', car });
});

exports.updateCar = asyncHandler(async (req, res) => {
  const car = await findByIdOrCode(Car, req.params.id, 'carCode');
  if (!car) {
    throw new AppError('Vehicle not found.', 404);
  }
  if (req.user.role === 'MANAGER' && !isCarInManagerScope(car, req.user)) {
    throw new AppError('Access denied. You can only edit vehicles assigned to you.', 403);
  }

  const updatable = [
    'name',
    'brand',
    'model',
    'type',
    'year',
    'fuel',
    'transmission',
    'seats',
    'mileage',
    'dailyRate',
    'city',
    'state',
    'image',
    'features',
    'status'
  ];

  for (const field of updatable) {
    if (req.body[field] !== undefined) {
      car[field] = req.body[field];
    }
  }
  if (req.body.registrationNumber || req.body.licensePlate) {
    car.registrationNumber = String(req.body.registrationNumber || req.body.licensePlate).toUpperCase();
  }
  if (req.user.role === 'ADMIN' && req.body.assignedManager) {
    const mgr = await findByIdOrCode(User, req.body.assignedManager, 'userId');
    if (!mgr || mgr.role !== 'MANAGER') {
      throw new AppError('Assigned manager must be a valid MANAGER.', 400);
    }
    car.assignedManager = mgr._id;
  }

  await car.save();
  await car.populate('assignedManager', 'userId name email city');
  res.json({ success: true, message: 'Vehicle updated successfully.', car });
});

exports.deleteCar = asyncHandler(async (req, res) => {
  const car = await findByIdOrCode(Car, req.params.id, 'carCode');
  if (!car) {
    throw new AppError('Vehicle not found.', 404);
  }
  if (req.user.role === 'MANAGER' && !isCarInManagerScope(car, req.user)) {
    throw new AppError('Access denied. You can only remove vehicles assigned to you.', 403);
  }

  const activeBooking = await Reservation.findOne({
    car: car._id,
    status: { $in: ['approved', 'in-progress'] }
  });
  if (activeBooking) {
    throw new AppError('Cannot delete a vehicle with active or approved reservations.', 400);
  }

  await car.deleteOne();
  res.json({ success: true, message: 'Vehicle removed from fleet.' });
});
