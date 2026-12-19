const Coupon = require('../models/Coupon');
const Review = require('../models/Review');
const Booking = require('../models/Booking');
const Bus = require('../models/Bus');
const Support = require('../models/Support');
const Notification = require('../models/Notification');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { validateCoupon } = require('../services/couponService');
const { ticketSignature } = require('../utils/signature');
const { safeEqualHex } = require('../utils/signature');

// ------------------------------------------------------------ coupons
exports.listCoupons = asyncHandler(async (req, res) => {
  const now = new Date();
  const coupons = await Coupon.find({ active: true, validFrom: { $lte: now }, validTo: { $gt: now } })
    .sort({ value: -1 })
    .select('code title description type value maxDiscount minAmount validTo')
    .lean();
  res.json({ success: true, coupons });
});

exports.validate = asyncHandler(async (req, res) => {
  const { coupon, discount } = await validateCoupon({ code: req.body.code, amount: req.body.amount, userId: req.user._id });
  res.json({ success: true, message: `${coupon.code} applied – you save ₹${discount}`, code: coupon.code, title: coupon.title, discount });
});

// ------------------------------------------------------------ reviews
async function refreshBusRating(busId) {
  const [agg] = await Review.aggregate([
    { $match: { bus: busId, visible: true } },
    { $group: { _id: '$bus', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await Bus.updateOne(
    { _id: busId },
    { rating: agg ? Math.round(agg.avg * 10) / 10 : 0, ratingCount: agg ? agg.count : 0 }
  );
}
exports.refreshBusRating = refreshBusRating;

exports.createReview = asyncHandler(async (req, res) => {
  const booking = await Booking.findOne({ _id: req.body.bookingId, user: req.user._id });
  if (!booking || booking.status !== 'confirmed') throw new ApiError(400, 'Only completed trips can be reviewed.');
  if (booking.arrivalAt > new Date()) throw new ApiError(400, 'You can review this trip after you have arrived.');
  if (await Review.exists({ user: req.user._id, bus: booking.bus })) {
    throw new ApiError(409, 'You have already reviewed this bus.');
  }
  const review = await Review.create({
    user: req.user._id,
    bus: booking.bus,
    booking: booking._id,
    rating: req.body.rating,
    title: req.body.title,
    comment: req.body.comment,
    featured: req.body.rating >= 4 && (req.body.comment || '').length > 40,
  });
  await refreshBusRating(booking.bus);
  res.status(201).json({ success: true, message: 'Thanks for your review!', review });
});

// ------------------------------------------------------------ support
exports.createSupport = asyncHandler(async (req, res) => {
  const ticket = await Support.create({ ...req.body, user: req.user ? req.user._id : undefined });
  res.status(201).json({
    success: true,
    message: `Thanks! Your request #${String(ticket._id).slice(-6).toUpperCase()} has been received. We usually reply within 24 hours.`,
    ticket,
  });
});

exports.mySupport = asyncHandler(async (req, res) => {
  const tickets = await Support.find({ user: req.user._id }).sort({ updatedAt: -1 }).lean();
  res.json({ success: true, tickets });
});

exports.replySupport = asyncHandler(async (req, res) => {
  const ticket = await Support.findOne({ _id: req.params.id, user: req.user._id });
  if (!ticket) throw new ApiError(404, 'Request not found.');
  ticket.replies.push({ by: 'user', name: req.user.name, message: req.body.message });
  if (ticket.status === 'resolved') ticket.status = 'open';
  await ticket.save();
  res.json({ success: true, message: 'Reply sent.', ticket });
});

// ------------------------------------------------------------ notifications
exports.listNotifications = asyncHandler(async (req, res) => {
  const [items, unread] = await Promise.all([
    Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50).lean(),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);
  res.json({ success: true, notifications: items, unread });
});

exports.markRead = asyncHandler(async (req, res) => {
  const filter = { user: req.user._id };
  if (req.params.id !== 'all') filter._id = req.params.id;
  await Notification.updateMany(filter, { read: true });
  res.json({ success: true });
});

// ------------------------------------------------------------ ticket verification (QR)
exports.verifyTicket = asyncHandler(async (req, res) => {
  const pnr = String(req.params.pnr).toUpperCase();
  const booking = await Booking.findOne({ pnr }).lean();
  const sigOk = safeEqualHex(String(req.query.sig || ''), ticketSignature(pnr, env.jwtSecret));
  if (!booking || !sigOk) {
    return res.status(404).json({ success: false, valid: false, message: 'Ticket could not be verified. It may be invalid or tampered with.' });
  }
  const initials = (n) => n.split(' ').map((w, i) => (i === 0 ? w : `${w[0]}.`)).join(' ');
  return res.json({
    success: true,
    valid: booking.status === 'confirmed',
    status: booking.status,
    boarded: Boolean(booking.boardedAt),
    ticket: {
      pnr: booking.pnr,
      from: booking.fromName,
      to: booking.toName,
      busName: booking.busName,
      operator: booking.operatorName,
      departureAt: booking.departureAt,
      boarding: booking.boarding && booking.boarding.name,
      passengers: booking.seats.map((s) => ({ name: initials(s.passenger.name), seat: s.seatNumber })),
    },
  });
});
