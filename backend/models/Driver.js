const mongoose = require('mongoose');

const driverSchema = new mongoose.Schema(
  {
    driverCode: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true
    },
    fullName: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    phone: {
      type: String,
      required: true,
      trim: true
    },
    licenseNumber: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true
    },
    licenseExpiry: {
      type: Date,
      required: true
    },
    address: {
      type: String,
      required: true,
      trim: true
    },
    city: {
      type: String,
      required: true,
      trim: true
    },
    experienceYears: {
      type: Number,
      required: true,
      min: 1
    },
    experience: {
      type: String,
      required: true
    },
    assignedVehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Car',
      default: null
    },
    assignedManager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    availability: {
      type: String,
      enum: ['active', 'on-trip', 'off-duty'],
      default: 'active'
    },
    rating: {
      type: Number,
      default: 4.8,
      min: 1,
      max: 5
    },
    totalTrips: {
      type: Number,
      default: 0
    },
    totalEarnings: {
      type: Number,
      default: 0
    },
    profilePhoto: {
      type: String,
      default: ''
    },
    eligibleCategories: {
      type: [String],
      default: ['Hatchback', 'Sedan', 'Premium Sedan', 'SUV', 'MUV', 'Luxury EV', 'Luxury SUV']
    },
    expectedDailyRate: {
      type: Number,
      default: 1200,
      min: 0
    }
  },
  {
    timestamps: true
  }
);

driverSchema.index({ city: 1, availability: 1 });
driverSchema.index({ assignedManager: 1 });

module.exports = mongoose.model('Driver', driverSchema);
