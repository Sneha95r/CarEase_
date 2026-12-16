const mongoose = require('mongoose');

const tripSchema = new mongoose.Schema(
  {
    tripCode: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    reservation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Reservation',
      required: true,
      unique: true
    },
    assignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DriverAssignment',
      default: null
    },
    driverFeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DriverFee',
      default: null
    },
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      required: true
    },
    driverUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    car: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Car',
      required: true
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    pickupLocation: {
      type: String,
      required: true,
      trim: true
    },
    dropoffLocation: {
      type: String,
      required: true,
      trim: true
    },
    pickupDate: {
      type: Date,
      required: true
    },
    returnDate: {
      type: Date,
      required: true
    },
    status: {
      type: String,
      enum: ['ASSIGNED', 'ACCEPTED', 'ON_THE_WAY', 'TRIP_STARTED', 'TRIP_COMPLETED', 'CANCELLED'],
      default: 'ASSIGNED'
    },
    driverEarnings: {
      type: Number,
      default: 0,
      min: 0
    },
    statusHistory: [
      {
        status: {
          type: String,
          enum: ['ASSIGNED', 'ACCEPTED', 'ON_THE_WAY', 'TRIP_STARTED', 'TRIP_COMPLETED', 'CANCELLED']
        },
        timestamp: {
          type: Date,
          default: Date.now
        },
        note: {
          type: String,
          default: ''
        }
      }
    ]
  },
  {
    timestamps: true
  }
);

tripSchema.index({ driver: 1, status: 1 });
tripSchema.index({ driverUser: 1, status: 1 });

module.exports = mongoose.model('Trip', tripSchema);
