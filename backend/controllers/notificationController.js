const Notification = require('../models/Notification');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

exports.getNotifications = asyncHandler(async (req, res) => {
  const notifications = await Notification.find({ recipientId: req.user._id })
    .populate('relatedReservationId', 'bookingId bookingStatus confirmationId')
    .sort({ createdAt: -1 })
    .limit(40);

  const unreadCount = await Notification.countDocuments({
    recipientId: req.user._id,
    isRead: false
  });

  res.json({ success: true, unreadCount, notifications });
});

exports.markAsRead = asyncHandler(async (req, res) => {
  const notif = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipientId: req.user._id },
    { $set: { isRead: true } },
    { new: true }
  );
  if (!notif) {
    throw new AppError('Notification not found.', 404);
  }
  res.json({ success: true, notification: notif });
});

exports.markAllRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { recipientId: req.user._id, isRead: false },
    { $set: { isRead: true } }
  );
  res.json({ success: true, message: 'All notifications marked as read.' });
});
