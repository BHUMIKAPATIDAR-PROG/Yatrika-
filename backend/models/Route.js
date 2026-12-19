const mongoose = require('mongoose');

const routeSchema = new mongoose.Schema(
  {
    from: { type: mongoose.Schema.Types.ObjectId, ref: 'City', required: true },
    to: { type: mongoose.Schema.Types.ObjectId, ref: 'City', required: true },
    fromName: { type: String, required: true, trim: true },
    toName: { type: String, required: true, trim: true },
    distanceKm: { type: Number, required: true, min: 1 },
    typicalDurationMin: { type: Number, required: true, min: 10 },
    popular: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

routeSchema.index({ from: 1, to: 1 }, { unique: true });
routeSchema.index({ fromName: 1, toName: 1 });

routeSchema.pre('validate', function check(next) {
  if (this.from && this.to && String(this.from) === String(this.to)) {
    return next(new Error('Source and destination must be different cities'));
  }
  return next();
});

module.exports = mongoose.models.Route || mongoose.model('Route', routeSchema);
