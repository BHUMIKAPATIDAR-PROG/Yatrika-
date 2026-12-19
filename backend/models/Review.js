const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    bus: { type: mongoose.Schema.Types.ObjectId, ref: 'Bus', required: true, index: true },
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking' },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, default: '', trim: true, maxlength: 100 },
    comment: { type: String, default: '', trim: true, maxlength: 1000 },
    visible: { type: Boolean, default: true },
    featured: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// one review per user per bus
reviewSchema.index({ user: 1, bus: 1 }, { unique: true });
reviewSchema.index({ featured: 1, visible: 1 });

module.exports = mongoose.models.Review || mongoose.model('Review', reviewSchema);
