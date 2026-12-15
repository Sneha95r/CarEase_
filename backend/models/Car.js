const mongoose = require('mongoose');

const carSchema = new mongoose.Schema(
  {
    carCode: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    name: {
      type: String,
      required: [true, 'Vehicle name is required'],
      trim: true
    },
    brand: {
      type: String,
      required: [true, 'Brand is required'],
      trim: true
    },
    model: {
      type: String,
      required: [true, 'Model is required'],
      trim: true
    },
    type: {
      type: String,
      enum: ['Hatchback', 'Sedan', 'SUV', 'Luxury EV', 'Luxury SUV', 'MUV', 'Premium Sedan'],
      required: true
    },
    year: {
      type: Number,
      required: true,
      min: 2015,
      max: 2027
    },
    registrationNumber: {
      type: String,
      required: [true, 'Registration number is required'],
      unique: true,
      uppercase: true,
      trim: true
    },
    fuel: {
      type: String,
      enum: ['Petrol', 'Diesel', 'Electric', 'Hybrid', 'CNG'],
      required: true
    },
    transmission: {
      type: String,
      enum: ['Manual', 'Automatic'],
      default: 'Automatic'
    },
    seats: {
      type: Number,
      required: true,
      min: 2,
      max: 12
    },
    mileage: {
      type: Number,
      required: true,
      min: 1
    },
    dailyRate: {
      type: Number,
      required: true,
      min: 500
    },
    city: {
      type: String,
      required: true,
      trim: true
    },
    state: {
      type: String,
      required: true,
      trim: true
    },
    image: {
      type: String,
      required: true,
      trim: true
    },
    features: {
      type: [String],
      default: []
    },
    status: {
      type: String,
      enum: ['available', 'rented', 'maintenance', 'disabled'],
      default: 'available'
    },
    assignedManager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

carSchema.virtual('licensePlate').get(function getLicensePlate() {
  return this.registrationNumber;
});

carSchema.index({ status: 1, type: 1, city: 1 });
carSchema.index({ assignedManager: 1 });

module.exports = mongoose.model('Car', carSchema);
