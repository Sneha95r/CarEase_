const Car = require('../models/Car');

async function getManagerCarFilter(user) {
  const clauses = [{ assignedManager: user._id }];
  if (user.assignedCity && user.assignedCity.trim()) {
    clauses.push({ city: new RegExp(`^${user.assignedCity.trim()}$`, 'i') });
  }
  return { $or: clauses };
}

async function getManagerCarIds(user) {
  const filter = await getManagerCarFilter(user);
  const cars = await Car.find(filter).select('_id');
  return cars.map((c) => c._id);
}

function isCarInManagerScope(car, user) {
  if (!car || !user) return false;
  if (user.role === 'ADMIN') return true;
  if (car.assignedManager && car.assignedManager.equals(user._id)) return true;
  if (
    user.assignedCity &&
    car.city &&
    car.city.trim().toLowerCase() === user.assignedCity.trim().toLowerCase()
  ) {
    return true;
  }
  return false;
}

function isDriverInManagerScope(driver, user) {
  if (!driver || !user) return false;
  if (user.role === 'ADMIN') return true;
  if (driver.assignedManager && driver.assignedManager.equals(user._id)) return true;
  if (
    user.assignedCity &&
    driver.city &&
    driver.city.trim().toLowerCase() === user.assignedCity.trim().toLowerCase()
  ) {
    return true;
  }
  return false;
}

module.exports = {
  getManagerCarFilter,
  getManagerCarIds,
  isCarInManagerScope,
  isDriverInManagerScope
};
