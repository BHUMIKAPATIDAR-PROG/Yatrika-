const mongoose = require('mongoose');

/** One departure of one bus on one calendar day (IST). */
const scheduleSchema = new mongoose.Schema(
  {
    bus: { type: mongoose.Schema.Types.ObjectId, ref: 'Bus', required: true },
    route: { type: mongoose.Schema.Types.ObjectId, ref: 'Route', required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // 'YYYY-MM-DD' (IST)
    departureAt: { type: Date, required: true },
    arrivalAt: { type: Date, required: true },
    priceMultiplier: { type: Number, default: 1, min: 0.5, max: 3 },
    status: { type: String, enum: ['scheduled', 'cancelled'], default: 'scheduled' },
  },
  { timestamps: true }
);

scheduleSchema.index({ bus: 1, date: 1 }, { unique: true });
scheduleSchema.index({ route: 1, date: 1, status: 1 });
scheduleSchema.index({ departureAt: 1 });

module.exports = mongoose.models.Schedule || mongoose.model('Schedule', scheduleSchema);
