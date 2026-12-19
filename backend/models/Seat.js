const mongoose = require('mongoose');

/**
 * One physical seat/berth for one schedule.
 *
 * Status model (kept separate on purpose):
 *   available -> locked (temporary, expires at lockExpiresAt) -> booked (permanent)
 * The customer UI shows both `locked` and `booked` as red/unavailable,
 * but the backend distinguishes them so locks can expire automatically.
 *
 * Concurrency: every transition is a single-document conditional update
 * (compare-and-set), so two users can never hold the same seat, with or without
 * multi-document transactions (works on standalone MongoDB as well as replica sets).
 */
const seatSchema = new mongoose.Schema(
  {
    schedule: { type: mongoose.Schema.Types.ObjectId, ref: 'Schedule', required: true },
    seatNumber: { type: String, required: true },
    deck: { type: String, enum: ['lower', 'upper'], default: 'lower' },
    row: { type: Number, required: true },
    col: { type: Number, required: true },
    position: { type: String, enum: ['window', 'aisle'], required: true },
    price: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['available', 'locked', 'booked'], default: 'available' },
    lockedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    lockExpiresAt: { type: Date },
    lockToken: { type: String },
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking' },
  },
  { timestamps: false }
);

seatSchema.index({ schedule: 1, seatNumber: 1 }, { unique: true });
seatSchema.index({ status: 1, lockExpiresAt: 1 });
seatSchema.index({ schedule: 1, lockedBy: 1 });
seatSchema.index({ booking: 1 });

module.exports = mongoose.models.Seat || mongoose.model('Seat', seatSchema);
