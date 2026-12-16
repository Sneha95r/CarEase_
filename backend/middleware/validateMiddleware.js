const AppError = require('../utils/AppError');

const VALID_ROLES = ['ADMIN', 'MANAGER', 'CUSTOMER', 'DRIVER'];

function validateEmail(email) {
  return typeof email === 'string' && /^\S+@\S+\.\S+$/.test(email.trim());
}

function validateLogin(req, _res, next) {
  const { email, password, role } = req.body || {};
  if (!validateEmail(email)) {
    return next(new AppError('Please provide a valid email address.', 400));
  }
  if (!password || typeof password !== 'string' || password.length < 4) {
    return next(new AppError('Password is required.', 400));
  }
  if (!role || !VALID_ROLES.includes(String(role).toUpperCase())) {
    return next(new AppError('Please select a valid role (ADMIN, MANAGER, CUSTOMER, DRIVER).', 400));
  }
  req.body.email = email.trim().toLowerCase();
  req.body.role = String(role).toUpperCase();
  next();
}

function validateRegister(req, _res, next) {
  const { name, email, password, phone, role } = req.body || {};
  const normalizedRole = role ? String(role).toUpperCase() : 'CUSTOMER';
  if (!VALID_ROLES.includes(normalizedRole)) {
    return next(new AppError('Please select a valid role (ADMIN, MANAGER, CUSTOMER, DRIVER).', 400));
  }
  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    return next(new AppError('Full name must be at least 2 characters.', 400));
  }
  if (!validateEmail(email)) {
    return next(new AppError('Please provide a valid email address.', 400));
  }
  if (!password || typeof password !== 'string' || password.length < 6) {
    return next(new AppError('Password must be at least 6 characters.', 400));
  }
  if (!phone || typeof phone !== 'string' || phone.trim().length < 8) {
    return next(new AppError('Please provide a valid Indian phone number.', 400));
  }
  req.body.role = normalizedRole;
  req.body.email = email.trim().toLowerCase();
  req.body.name = name.trim();
  req.body.phone = phone.trim();
  next();
}

function validateCarPayload(isUpdate = false) {
  return (req, _res, next) => {
    const body = req.body || {};
    if (!isUpdate) {
      const required = ['name', 'brand', 'type', 'year', 'registrationNumber', 'fuel', 'mileage', 'seats', 'dailyRate'];
      for (const field of required) {
        const altPlate = field === 'registrationNumber' ? body.licensePlate : undefined;
        if (body[field] === undefined && altPlate === undefined) {
          return next(new AppError(`Missing required vehicle field: ${field}`, 400));
        }
      }
    }
    if (body.dailyRate !== undefined && (Number.isNaN(Number(body.dailyRate)) || Number(body.dailyRate) < 500)) {
      return next(new AppError('Daily rental rate must be at least ₹500.', 400));
    }
    if (body.seats !== undefined && (Number(body.seats) < 2 || Number(body.seats) > 12)) {
      return next(new AppError('Seating capacity must be between 2 and 12.', 400));
    }
    if (body.mileage !== undefined && Number(body.mileage) <= 0) {
      return next(new AppError('Mileage must be a positive number.', 400));
    }
    next();
  };
}

function validateReservationCreate(req, _res, next) {
  const { carId, pickupDate, returnDate, pickupLocation } = req.body || {};
  if (!carId) {
    return next(new AppError('Vehicle ID is required.', 400));
  }
  if (!pickupDate || !returnDate) {
    return next(new AppError('Pickup date and return date are required.', 400));
  }
  const start = new Date(pickupDate);
  const end = new Date(returnDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return next(new AppError('Invalid pickup or return date format.', 400));
  }
  if (end <= start) {
    return next(new AppError('Return date must be strictly after pickup date.', 400));
  }
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const startDay = new Date(start);
  startDay.setUTCHours(0, 0, 0, 0);
  if (startDay < today) {
    return next(new AppError('Pickup date cannot be in the past.', 400));
  }
  if (!pickupLocation || typeof pickupLocation !== 'string' || !pickupLocation.trim()) {
    return next(new AppError('Pickup location is required.', 400));
  }
  next();
}

function validateFeedbackCreate(req, _res, next) {
  const { reservationId, rating, comment } = req.body || {};
  if (!reservationId) {
    return next(new AppError('Reservation ID is required.', 400));
  }
  const numRating = Number(rating);
  if (Number.isNaN(numRating) || numRating < 1 || numRating > 5) {
    return next(new AppError('Rating must be between 1 and 5.', 400));
  }
  if (!comment || typeof comment !== 'string' || comment.trim().length < 3) {
    return next(new AppError('Please provide a feedback comment (at least 3 characters).', 400));
  }
  next();
}

module.exports = {
  VALID_ROLES,
  validateLogin,
  validateRegister,
  validateCarPayload,
  validateReservationCreate,
  validateFeedbackCreate
};
