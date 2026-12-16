const mongoose = require('mongoose');

const driverFeeSchema = new mongoose.Schema(
  {
    feeCode: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    reservationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Reservation',
      required: true,
      unique: true
    },
    driverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      default: null
    },
    feeType: {
      type: String,
      enum: ['PER_DAY', 'FIXED_TRIP'],
      default: 'PER_DAY'
    },
    dailyRate: {
      type: Number,
      required: true,
      default: 1200,
      min: 0
    },
    numberOfDays: {
      type: Number,
      required: true,
      default: 1,
      min: 1
    },
    baseFee: {
      type: Number,
      required: true,
      default: 1200,
      min: 0
    },
    additionalAllowance: {
      type: Number,
      default: 0,
      min: 0
    },
    overtimeFee: {
      type: Number,
      default: 0,
      min: 0
    },
    managerAdjustment: {
      type: Number,
      default: 0
    },
    finalAmount: {
      type: Number,
      required: true,
      min: 0
    },
    currency: {
      type: String,
      default: 'INR'
    },
    paymentStatus: {
      type: String,
      enum: ['PROPOSED', 'AGREED', 'REAPPROVAL_REQUIRED', 'PENDING', 'PAID', 'CANCELLED'],
      default: 'PROPOSED'
    },
    driverAgreed: {
      type: Boolean,
      default: false
    },
    agreedAt: {
      type: Date,
      default: null
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    adjustmentNote: {
      type: String,
      trim: true,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

driverFeeSchema.index({ driverId: 1, paymentStatus: 1 });

module.exports = mongoose.model('DriverFee', driverFeeSchema);
