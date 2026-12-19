const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Review = require('../models/Review');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { createPendingBooking } = require('../services/bookingService');
const { cancelBooking } = require('../services/paymentService');
const { buildTicketPdf, qrDataUrl } = require('../services/ticketService');
const { refundPercent, refundAmount, POLICY } = require('../utils/refundPolicy');

async function ownedBooking(req) {
  const booking = await Booking.findById(req.params.id);
  if (!booking || (String(booking.user) !== String(req.user._id) && req.user.role !== 'admin')) {
    throw new ApiError(404, 'Booking not found.');
  }
  return booking;
}

exports.create = asyncHandler(async (req, res) => {
  const booking = await createPendingBooking(req.user, req.body);
  res.status(201).json({ success: true, booking });
});

exports.mine = asyncHandler(async (req, res) => {
  const filter = { user: req.user._id, status: { $in: ['confirmed', 'cancelled', 'failed'] } };
  const bookings = await Booking.find(filter).sort({ departureAt: -1 }).limit(200).lean();
  const reviewed = await Review.find({ user: req.user._id, booking: { $in: bookings.map((b) => b._id) } }).select('booking').lean();
  const reviewedSet = new Set(reviewed.map((r) => String(r.booking)));
  const now = new Date();
  res.json({
    success: true,
    bookings: bookings.map((b) => ({
      ...b,
      isUpcoming: b.status === 'confirmed' && new Date(b.departureAt) > now,
      canReview: b.status === 'confirmed' && new Date(b.arrivalAt) < now && !reviewedSet.has(String(b._id)),
    })),
  });
});

exports.get = asyncHandler(async (req, res) => {
  const booking = await ownedBooking(req);
  const payment = await Payment.findOne({ booking: booking._id }).sort({ createdAt: -1 }).lean();
  const now = new Date();
  const canCancel = booking.status === 'confirmed' && booking.departureAt > now;
  const percent = canCancel ? refundPercent(booking.departureAt, now) : 0;
  const reviewed = await Review.exists({ user: booking.user, booking: booking._id });
  res.json({
    success: true,
    booking,
    payment: payment
      ? {
          status: payment.status,
          method: payment.method,
          razorpayPaymentId: payment.razorpayPaymentId,
          amount: payment.amount,
          capturedAt: payment.capturedAt,
          refund: payment.refund,
        }
      : null,
    qr: booking.status === 'confirmed' ? await qrDataUrl(booking.pnr) : null,
    canCancel,
    canReview: booking.status === 'confirmed' && booking.arrivalAt < now && !reviewed,
    cancellationPreview: canCancel ? { percent, amount: refundAmount(booking.fare, percent) } : null,
    policy: POLICY,
  });
});

exports.cancel = asyncHandler(async (req, res) => {
  const booking = await ownedBooking(req);
  const by = req.user.role === 'admin' && String(booking.user) !== String(req.user._id) ? 'admin' : 'user';
  const cancelled = await cancelBooking(booking, { by, reason: req.body.reason });
  res.json({ success: true, message: 'Booking cancelled. Your refund has been initiated.', booking: cancelled });
});

exports.ticketPdf = asyncHandler(async (req, res) => {
  const booking = await ownedBooking(req);
  if (booking.status !== 'confirmed' && booking.status !== 'cancelled') {
    throw new ApiError(400, 'A ticket is only available for confirmed bookings.');
  }
  const pdf = await buildTicketPdf(booking);
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="Yatrika-Ticket-${booking.pnr}.pdf"`,
    'Content-Length': pdf.length,
  });
  res.send(pdf);
});
