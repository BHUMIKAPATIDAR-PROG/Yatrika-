const Coupon = require('../models/Coupon');
const Booking = require('../models/Booking');
const ApiError = require('../utils/ApiError');

/**
 * Validates a coupon for a given base fare and returns the discount.
 * Throws ApiError(400) with a friendly message if it cannot be used.
 */
async function validateCoupon({ code, amount, userId }) {
  const coupon = await Coupon.findOne({ code: String(code).trim().toUpperCase() });
  const now = new Date();
  if (!coupon || !coupon.active) throw new ApiError(400, 'This coupon code is not valid.');
  if (coupon.validFrom > now) throw new ApiError(400, 'This coupon is not active yet.');
  if (coupon.validTo < now) throw new ApiError(400, 'This coupon has expired.');
  if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) {
    throw new ApiError(400, 'This coupon has reached its usage limit.');
  }
  if (amount < coupon.minAmount) {
    throw new ApiError(400, `Add bookings worth at least ₹${coupon.minAmount} to use ${coupon.code}.`);
  }
  if (coupon.perUserLimit > 0 && userId) {
    const used = await Booking.countDocuments({
      user: userId,
      'coupon.code': coupon.code,
      status: { $in: ['confirmed', 'confirming'] },
    });
    if (used >= coupon.perUserLimit) throw new ApiError(400, 'You have already used this coupon.');
  }
  let discount = coupon.type === 'percent' ? (amount * coupon.value) / 100 : coupon.value;
  if (coupon.type === 'percent' && coupon.maxDiscount > 0) discount = Math.min(discount, coupon.maxDiscount);
  discount = Math.min(Math.round(discount * 100) / 100, amount);
  return { coupon, discount };
}

module.exports = { validateCoupon };
