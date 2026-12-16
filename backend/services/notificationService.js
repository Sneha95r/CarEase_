const Notification = require('../models/Notification');
const User = require('../models/User');

async function createNotification({
  recipientId,
  recipientRole,
  title,
  message,
  notificationType,
  relatedReservationId = null
}) {
  if (!recipientId) return null;
  return Notification.create({
    recipientId,
    recipientRole,
    title,
    message,
    notificationType,
    relatedReservationId
  });
}

async function notifyAdmins({ title, message, notificationType, relatedReservationId = null }) {
  const admins = await User.find({ role: 'ADMIN', isActive: true }).select('_id');
  if (!admins.length) return [];
  const docs = admins.map((a) => ({
    recipientId: a._id,
    recipientRole: 'ADMIN',
    title,
    message,
    notificationType,
    relatedReservationId
  }));
  return Notification.insertMany(docs);
}

async function notifyManagersForCar({ car, title, message, notificationType, relatedReservationId = null }) {
  const recipients = new Set();
  if (car?.assignedManager) {
    recipients.add(car.assignedManager.toString());
  }
  if (car?.city) {
    const cityManagers = await User.find({
      role: 'MANAGER',
      isActive: true,
      assignedCity: new RegExp(`^${car.city.trim()}$`, 'i')
    }).select('_id');
    cityManagers.forEach((m) => recipients.add(m._id.toString()));
  }
  if (!recipients.size) return [];
  const docs = Array.from(recipients).map((id) => ({
    recipientId: id,
    recipientRole: 'MANAGER',
    title,
    message,
    notificationType,
    relatedReservationId
  }));
  return Notification.insertMany(docs);
}

module.exports = {
  createNotification,
  notifyAdmins,
  notifyManagersForCar
};
