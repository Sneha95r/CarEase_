const mongoose = require('mongoose');

const feedbackSchema = new mongoose.Schema(
  {
    feedbackCode: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    reservation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Reservation',
      required: true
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
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5
    },
    category: {
      type: String,
      default: 'Overall Experience',
      trim: true
    },
    comment: {
      type: String,
      required: [true, 'Feedback comment is required'],
      trim: true
    },
    managerResponse: {
      type: String,
      default: '',
      trim: true
    },
    respondedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    respondedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

feedbackSchema.index({ car: 1, createdAt: -1 });
feedbackSchema.index({ customer: 1 });
feedbackSchema.index({ reservation: 1 }, { unique: true });

module.exports = mongoose.model('Feedback', feedbackSchema);
