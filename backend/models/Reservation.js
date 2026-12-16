const mongoose = require('mongoose');

const BOOKING_STATUSES = [
  'REQUESTED',
  'UNDER_REVIEW',
  'APPROVED',
  'DRIVER_SEARCHING',
  'DRIVER_REQUESTED',
  'DRIVER_ACCEPTED',
  'CONFIRMED',
  'ACTIVE',
  'COMPLETED',
  'REJECTED',
  'CANCELLED'
];

const timelineEntrySchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    label: { type: String, required: true },
    message: { type: String, default: '' },
    actorRole: { type: String, default: 'SYSTEM' },
    timestamp: { type: Date, default: Date.now }
  },
  { _id: false }
);

const reservationSchema = new mongoose.Schema(
  {
    bookingId: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    confirmationId: {
      type: String,
      trim: true,
      default: ''
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    car: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Car',
      required: true
    },
    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    bookingDetails: {
      customerName: { type: String, default: '' },
      customerEmail: { type: String, default: '' },
      customerPhone: { type: String, default: '' },
      carName: { type: String, default: '' },
      specialInstructions: { type: String, default: '' }
    },
    pickupLocation: {
      type: String,
      required: [true, 'Pickup location is required'],
      trim: true
    },
    dropoffLocation: {
      type: String,
      required: [true, 'Drop-off location is required'],
      trim: true
    },
    pickupDate: {
      type: Date,
      required: [true, 'Pickup date is required']
    },
    returnDate: {
      type: Date,
      required: [true, 'Return date is required']
    },
    days: {
      type: Number,
      required: true,
      min: 1
    },
    dailyRate: {
      type: Number,
      required: true,
      min: 0
    },
    baseCarFee: {
      type: Number,
      required: true,
      min: 0
    },
    rentalAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    estimatedKm: {
      type: Number,
      default: 300,
      min: 0
    },
    fuelType: {
      type: String,
      default: 'Petrol'
    },
    mileage: {
      type: Number,
      default: 14
    },
    fuelUnitPrice: {
      type: Number,
      default: 102
    },
    fuelCost: {
      type: Number,
      default: 0,
      min: 0
    },
    otherCharges: {
      type: Number,
      default: 0,
      min: 0
    },
    rentalType: {
      type: String,
      enum: ['SELF_DRIVE', 'DRIVER_ASSISTED'],
      default: 'SELF_DRIVE'
    },
    driverOption: {
      type: String,
      enum: ['Self-Drive', 'Assigned Driver'],
      default: 'Self-Drive'
    },
    driverRequired: {
      type: Boolean,
      default: false
    },
    assignedDriver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      default: null
    },
    driverFeePerDay: {
      type: Number,
      default: 0
    },
    driverCost: {
      type: Number,
      default: 0
    },
    driverFee: {
      type: Number,
      default: 0
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0
    },
    paymentStatus: {
      type: String,
      enum: ['Pending', 'Advance Pending', 'Advance Paid', 'Paid', 'Refunded'],
      default: 'Advance Pending'
    },
    bookingStatus: {
      type: String,
      enum: BOOKING_STATUSES,
      default: 'REQUESTED'
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'in-progress', 'completed', 'cancelled'],
      default: 'pending'
    },
    tripStatus: {
      type: String,
      enum: ['NONE', 'ASSIGNED', 'ACCEPTED', 'ON_THE_WAY', 'TRIP_STARTED', 'TRIP_COMPLETED', 'CANCELLED'],
      default: 'NONE'
    },
    notes: {
      type: String,
      trim: true,
      default: ''
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: ''
    },
    cancelReason: {
      type: String,
      trim: true,
      default: ''
    },
    cancelledAt: {
      type: Date,
      default: null
    },
    reviewed: {
      type: Boolean,
      default: false
    },
    statusTimeline: {
      type: [timelineEntrySchema],
      default: []
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

reservationSchema.virtual('customerId').get(function () { return this.customer; });
reservationSchema.virtual('carId').get(function () { return this.car; });
reservationSchema.virtual('driverId').get(function () { return this.assignedDriver; });
reservationSchema.virtual('dropLocation').get(function () { return this.dropoffLocation; });

reservationSchema.index({ car: 1, bookingStatus: 1, pickupDate: 1, returnDate: 1 });
reservationSchema.index({ customer: 1, createdAt: -1 });
reservationSchema.index({ assignedDriver: 1, bookingStatus: 1 });
reservationSchema.index({ managerId: 1, bookingStatus: 1 });

module.exports = mongoose.model('Reservation', reservationSchema);
module.exports.BOOKING_STATUSES = BOOKING_STATUSES;
