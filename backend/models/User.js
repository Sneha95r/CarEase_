const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    name: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address']
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false
    },
    role: {
      type: String,
      enum: ['ADMIN', 'MANAGER', 'CUSTOMER', 'DRIVER'],
      required: true,
      default: 'CUSTOMER'
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true
    },
    address: {
      type: String,
      trim: true,
      default: ''
    },
    city: {
      type: String,
      trim: true,
      default: 'Kolkata'
    },
    state: {
      type: String,
      trim: true,
      default: 'West Bengal'
    },
    licenseNo: {
      type: String,
      trim: true,
      default: ''
    },
    membership: {
      type: String,
      enum: ['Silver', 'Gold', 'VIP Gold', 'Platinum'],
      default: 'Silver'
    },
    isActive: {
      type: Boolean,
      default: true
    },
    assignedCity: {
      type: String,
      trim: true,
      default: ''
    },
    createdByManager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    memberSince: {
      type: String,
      default: () =>
        new Date().toLocaleDateString('en-IN', {
          month: 'long',
          year: 'numeric'
        })
    }
  },
  {
    timestamps: true
  }
);

userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ city: 1 });

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.comparePassword = function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.toSafeObject = function toSafeObject() {
  const obj = this.toObject();
  delete obj.password;
  delete obj.__v;
  return obj;
};

module.exports = mongoose.model('User', userSchema);
