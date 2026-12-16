const mongoose = require('mongoose');

const ASSIGNMENT_STATUSES = ['PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'CANCELLED'];

const driverAssignmentSchema = new mongoose.Schema(
  {
    assignmentCode: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    reservationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Reservation',
      required: true
    },
    driverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      required: true
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    proposedFee: {
      type: Number,
      required: true,
      min: 0
    },
    acceptedFee: {
      type: Number,
      default: null
    },
    feeDetails: {
      feeType: { type: String, enum: ['PER_DAY', 'FIXED_TRIP'], default: 'PER_DAY' },
      dailyRate: { type: Number, default: 1200 },
      numberOfDays: { type: Number, default: 1 },
      additionalAllowance: { type: Number, default: 0 },
      overtimeFee: { type: Number, default: 0 },
      managerAdjustment: { type: Number, default: 0 }
    },
    assignmentStatus: {
      type: String,
      enum: ASSIGNMENT_STATUSES,
      default: 'PENDING'
    },
    sentAt: {
      type: Date,
      default: Date.now
    },
    respondedAt: {
      type: Date,
      default: null
    },
    declineReason: {
      type: String,
      trim: true,
      default: ''
    },
    expiresAt: {
      type: Date,
      required: true
    }
  },
  {
    timestamps: true
  }
);

driverAssignmentSchema.index({ driverId: 1, assignmentStatus: 1, expiresAt: 1 });
driverAssignmentSchema.index({ reservationId: 1, createdAt: -1 });
driverAssignmentSchema.index(
  { reservationId: 1 },
  {
    unique: true,
    partialFilterExpression: { assignmentStatus: { $in: ['PENDING', 'ACCEPTED'] } }
  }
);

module.exports = mongoose.model('DriverAssignment', driverAssignmentSchema);
module.exports.ASSIGNMENT_STATUSES = ASSIGNMENT_STATUSES;
