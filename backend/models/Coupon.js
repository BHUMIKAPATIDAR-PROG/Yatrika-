const mongoose = require('mongoose');

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    type: { type: String, enum: ['percent', 'flat'], required: true },
    value: { type: Number, required: true, min: 1 },
    maxDiscount: { type: Number, default: 0 }, // 0 = no cap (percent coupons)
    minAmount: { type: Number, default: 0 },
    validFrom: { type: Date, default: Date.now },
    validTo: { type: Date, required: true },
    usageLimit: { type: Number, default: 0 }, // 0 = unlimited
    usedCount: { type: Number, default: 0 },
    perUserLimit: { type: Number, default: 1 }, // 0 = unlimited
    showOnHome: { type: Boolean, default: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

couponSchema.pre('validate', function check(next) {
  if (this.type === 'percent' && this.value > 100) return next(new Error('Percent coupon cannot exceed 100'));
  return next();
});

module.exports = mongoose.models.Coupon || mongoose.model('Coupon', couponSchema);
