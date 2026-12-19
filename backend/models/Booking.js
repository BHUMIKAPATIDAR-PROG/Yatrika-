const mongoose = require('mongoose');

const bookedSeatSchema = new mongoose.Schema(
  {
    seatNumber: { type: String, required: true },
    deck: { type: String, default: 'lower' },
    position: { type: String, default: 'window' },
    price: { type: Number, required: true },
    passenger: {
      name: { type: String, required: true, trim: true },
      age: { type: Number, required: true, min: 1, max: 120 },
      gender: { type: String, enum: ['male', 'female', 'other'], required: true },
    },
  },
  { _id: false }
);

const pointSnapshot = new mongoose.Schema(
  { name: String, landmark: String, time: Date },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    pnr: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    schedule: { type: mongoose.Schema.Types.ObjectId, ref: 'Schedule', required: true, index: true },
    bus: { type: mongoose.Schema.Types.ObjectId, ref: 'Bus', required: true },
    route: { type: mongoose.Schema.Types.ObjectId, ref: 'Route', required: true },
    fromName: String,
    toName: String,
    busName: String,
    operatorName: String,
    busType: String,
    isAC: Boolean,
    journeyDate: { type: String, required: true },
    departureAt: { type: Date, required: true },
    arrivalAt: { type: Date, required: true },
    boarding: pointSnapshot,
    dropping: pointSnapshot,
    seats: { type: [bookedSeatSchema], validate: (v) => v.length > 0 },
    contact: {
      mobile: { type: String, required: true },
      email: { type: String, required: true },
      emergencyName: { type: String, default: '' },
      emergencyMobile: { type: String, default: '' },
    },
    fare: {
      baseFare: { type: Number, required: true },
      taxes: { type: Number, required: true },
      convenienceFee: { type: Number, required: true },
      discount: { type: Number, default: 0 },
      total: { type: Number, required: true },
    },
    coupon: { code: String, description: String },
    status: {
      type: String,
      enum: ['pending_payment', 'confirming', 'confirmed', 'cancelled', 'expired', 'failed'],
      default: 'pending_payment',
      index: true,
    },
    confirmingAt: { type: Date },
    expiresAt: { type: Date, required: true }, // seat-lock expiry for pending bookings
    confirmedAt: { type: Date },
    failureReason: { type: String },
    payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
    cancellation: {
      cancelledAt: Date,
      cancelledBy: { type: String, enum: ['user', 'admin'] },
      reason: String,
      refundPercent: Number,
      refundAmount: Number,
    },
    boardedAt: { type: Date },
    seeded: { type: Boolean, default: false },
  },
  { timestamps: true }
);

bookingSchema.index({ createdAt: -1 });
bookingSchema.index({ status: 1, confirmedAt: -1 });
bookingSchema.index({ status: 1, expiresAt: 1 });

module.exports = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);
