const Car = require('../models/Car');
const Reservation = require('../models/Reservation');
const Feedback = require('../models/Feedback');
const asyncHandler = require('../utils/asyncHandler');
const { getManagerCarFilter } = require('../services/managerScopeService');

exports.getReports = asyncHandler(async (req, res) => {
  const carFilter = req.user.role === 'MANAGER' ? await getManagerCarFilter(req.user) : {};
  const cars = await Car.find(carFilter);
  const carIds = cars.map((c) => c._id);

  const resFilter = req.user.role === 'MANAGER' ? { car: { $in: carIds } } : {};
  const reservations = await Reservation.find(resFilter).populate('car', 'type name');
  const feedback = await Feedback.find(req.user.role === 'MANAGER' ? { car: { $in: carIds } } : {});

  const nonCancelled = reservations.filter((r) => r.status !== 'cancelled');
  const totalRevenue = nonCancelled.reduce((sum, r) => sum + (r.totalAmount || 0), 0);

  // Fleet breakdown
  const fleetBreakdown = {
    available: cars.filter((c) => c.status === 'available').length,
    rented: cars.filter((c) => c.status === 'rented').length,
    maintenance: cars.filter((c) => c.status === 'maintenance').length,
    disabled: cars.filter((c) => c.status === 'disabled').length
  };

  // Bookings by vehicle type
  const typeCountsMap = {};
  cars.forEach((c) => {
    if (!typeCountsMap[c.type]) typeCountsMap[c.type] = 0;
  });
  reservations.forEach((r) => {
    const t = r.car?.type || 'Other';
    typeCountsMap[t] = (typeCountsMap[t] || 0) + 1;
  });

  // Monthly booking & revenue trend (last 6 months based on pickupDate)
  const months = [];
  const now = new Date();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    months.push({
      key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleDateString('en-IN', { month: 'short' }),
      bookings: 0,
      revenue: 0
    });
  }
  const monthMap = new Map(months.map((m) => [m.key, m]));
  reservations.forEach((r) => {
    const d = new Date(r.pickupDate);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const bucket = monthMap.get(key);
    if (bucket) {
      bucket.bookings += 1;
      if (r.status !== 'cancelled') {
        bucket.revenue += r.totalAmount || 0;
      }
    }
  });

  const activeCarsCount = fleetBreakdown.available + fleetBreakdown.rented;
  const utilizationRate = cars.length ? Math.round((activeCarsCount / cars.length) * 100) : 0;
  const avgDailyRate = nonCancelled.length
    ? Math.round(nonCancelled.reduce((s, r) => s + (r.dailyRate || 0), 0) / nonCancelled.length)
    : 0;
  const avgRating = feedback.length
    ? Number((feedback.reduce((s, f) => s + f.rating, 0) / feedback.length).toFixed(1))
    : 0;

  // Customer retention (customers with >= 2 bookings)
  const custBookingCounts = new Map();
  reservations.forEach((r) => {
    const cid = r.customer?.toString();
    if (cid) custBookingCounts.set(cid, (custBookingCounts.get(cid) || 0) + 1);
  });
  const totalUniqueCustomers = custBookingCounts.size;
  const repeatCustomers = Array.from(custBookingCounts.values()).filter((c) => c >= 2).length;
  const retentionRate = totalUniqueCustomers ? Math.round((repeatCustomers / totalUniqueCustomers) * 100) : 0;

  res.json({
    success: true,
    summary: {
      totalCars: cars.length,
      availableCars: fleetBreakdown.available,
      pendingReservations: reservations.filter((r) => r.status === 'pending').length,
      totalReservations: reservations.length,
      totalRevenue,
      utilizationRate,
      avgDailyRate,
      retentionRate,
      maintenanceCount: fleetBreakdown.maintenance,
      avgRating,
      totalReviews: feedback.length
    },
    fleetBreakdown,
    bookingsByType: Object.entries(typeCountsMap).map(([type, count]) => ({ type, count })),
    monthlyTrend: months
  });
});
