const Razorpay = require('razorpay');
const env = require('../config/env');
const Payment = require('../models/Payment');
const Booking = require('../models/Booking');
const Seat = require('../models/Seat');
const ApiError = require('../utils/ApiError');
const { verifyPaymentSignature, verifyWebhookSignature } = require('../utils/signature');
const { refundPercent, refundAmount } = require('../utils/refundPolicy');
const seatService = require('./seatService');
const { notify } = require('./notificationService');
const email = require('./emailService');
const { buildTicketPdf } = require('./ticketService');
const Coupon = require('../models/Coupon');

let client = null;
/** Lazily builds the Razorpay SDK client. Tests can inject a fake with setRazorpayClient(). */
function getRazorpay() {
  if (client) return client;
  if (!env.razorpayConfigured) {
    throw new ApiError(
      503,
      'Online payments are not configured on this server. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (test keys) to backend/.env.'
    );
  }
  client = new Razorpay({ key_id: env.razorpay.keyId, key_secret: env.razorpay.keySecret });
  return client;
}
const setRazorpayClient = (c) => {
  client = c;
};
const keySecret = () => env.razorpay.keySecret;

const addEvent = (payment, type, info = '') => {
  payment.events.push({ type, info: String(info).slice(0, 300), at: new Date() });
};

// ---------------------------------------------------------------- order creation
async function createOrder(user, bookingId) {
  const booking = await Booking.findOne({ _id: bookingId, user: user._id });
  if (!booking) throw new ApiError(404, 'Booking not found.');
  if (booking.status === 'confirmed') throw new ApiError(409, 'This booking is already paid and confirmed.');
  if (booking.status !== 'pending_payment') throw new ApiError(409, 'This booking can no longer be paid. Please search again.');
  if (booking.expiresAt <= new Date()) {
    throw new ApiError(410, 'Your seat hold has expired. Please select your seats again.');
  }

  // seats must still be locked by this user
  const now = new Date();
  const held = await Seat.countDocuments({
    schedule: booking.schedule,
    seatNumber: { $in: booking.seats.map((s) => s.seatNumber) },
    status: 'locked',
    lockedBy: user._id,
    lockExpiresAt: { $gt: now },
  });
  if (held !== booking.seats.length) {
    throw new ApiError(410, 'Your seat hold has expired. Please select your seats again.');
  }

  const rz = getRazorpay();
  const amountPaise = Math.round(booking.fare.total * 100);

  // Duplicate-payment prevention: re-use the open order for this booking instead of making a new one.
  let payment = await Payment.findOne({ booking: booking._id, status: 'created', amountPaise });
  if (!payment) {
    let order;
    try {
      order = await rz.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt: booking.pnr,
        notes: { bookingId: String(booking._id), pnr: booking.pnr },
      });
    } catch (err) {
      const msg = (err && err.error && err.error.description) || err.message || 'Unknown error';
      throw new ApiError(502, `Could not start the payment: ${msg}`);
    }
    payment = await Payment.create({
      booking: booking._id,
      user: user._id,
      razorpayOrderId: order.id,
      amount: booking.fare.total,
      amountPaise,
      currency: 'INR',
      status: 'created',
      events: [{ type: 'order_created', info: order.id }],
    });
    booking.payment = payment._id;
    await booking.save();
  }

  return {
    keyId: env.razorpay.keyId,
    orderId: payment.razorpayOrderId,
    amount: amountPaise,
    currency: 'INR',
    bookingId: booking._id,
    pnr: booking.pnr,
    expiresAt: booking.expiresAt,
    prefill: { name: booking.seats[0].passenger.name, email: booking.contact.email, contact: booking.contact.mobile },
  };
}

/**
 * DEMO payment (development only). Available when DEMO_PAYMENTS is on, the app is not in production and no
 * Razorpay keys are configured. The server itself confirms the booking, through the same code path as a real
 * captured payment, and the payment is stored with method "demo" so it can never be mistaken for real money.
 */
function demoPaymentsAvailable() {
  return env.demoPayments && !env.razorpayConfigured;
}

async function demoPay(user, bookingId, method = 'demo') {
  if (!demoPaymentsAvailable()) throw new ApiError(403, 'Demo payments are not enabled on this server.');
  const booking = await Booking.findOne({ _id: bookingId, user: user._id });
  if (!booking) throw new ApiError(404, 'Booking not found.');
  if (booking.status === 'confirmed') return { status: 'success', booking };
  if (booking.status !== 'pending_payment') throw new ApiError(409, 'This booking can no longer be paid. Please search again.');
  if (booking.expiresAt <= new Date()) throw new ApiError(410, 'Your seat hold has expired. Please select your seats again.');
  const held = await Seat.countDocuments({
    schedule: booking.schedule,
    seatNumber: { $in: booking.seats.map((s) => s.seatNumber) },
    status: 'locked',
    lockedBy: user._id,
    lockExpiresAt: { $gt: new Date() },
  });
  if (held !== booking.seats.length) throw new ApiError(410, 'Your seat hold has expired. Please select your seats again.');

  const stamp = `${booking.pnr}_${Date.now()}`;
  const amountPaise = Math.round(booking.fare.total * 100);
  const payment = await Payment.create({
    booking: booking._id,
    user: user._id,
    razorpayOrderId: `order_demo_${stamp}`,
    amount: booking.fare.total,
    amountPaise,
    currency: 'INR',
    status: 'created',
    method: `demo-${method}`,
    events: [{ type: 'demo_payment', info: 'Simulated payment (no Razorpay keys configured)' }],
  });
  booking.payment = payment._id;
  await booking.save();
  const result = await handleCaptured({ orderId: payment.razorpayOrderId, paymentId: `pay_demo_${stamp}`, amountPaise, method: `demo-${method}` });
  const fresh = result.booking || (await Booking.findById(booking._id));
  return { status: fresh && fresh.status === 'confirmed' ? 'success' : 'failed', booking: fresh };
}

// ---------------------------------------------------------------- confirmation
/**
 * Moves a booking from pending -> confirmed exactly once (CAS on status), books the seats
 * permanently, and refunds automatically if the seats were lost in the meantime.
 */
async function confirmBooking(bookingId, payment) {
  const now = new Date();
  const staleConfirming = new Date(now.getTime() - 2 * 60 * 1000);
  const booking = await Booking.findOneAndUpdate(
    {
      _id: bookingId,
      $or: [
        { status: { $in: ['pending_payment', 'expired'] } },
        { status: 'confirming', confirmingAt: { $lte: staleConfirming } },
      ],
    },
    { $set: { status: 'confirming', confirmingAt: now, payment: payment._id } },
    { new: true }
  );

  if (!booking) {
    // someone else (verify call / webhook) is handling it or it's already final
    return Booking.findById(bookingId);
  }

  const ok = await seatService.bookSeatsForBooking(booking);
  if (!ok) {
    booking.status = 'failed';
    booking.failureReason = 'Seats were no longer available when the payment completed. A full refund has been initiated.';
    await booking.save();
    await issueRefund(payment, payment.amount, { percent: 100, note: 'Seats unavailable after payment – automatic full refund' });
    await notify(booking.user, {
      type: 'refund',
      title: 'Payment refunded',
      message: `Seats for ${booking.fromName} → ${booking.toName} were taken before your payment completed. Your full amount will be refunded.`,
      link: '/bookings',
    });
    return booking;
  }

  booking.status = 'confirmed';
  booking.confirmedAt = new Date();
  await booking.save();

  if (booking.coupon && booking.coupon.code) {
    await Coupon.updateOne({ code: booking.coupon.code }, { $inc: { usedCount: 1 } });
  }
  await notify(booking.user, {
    type: 'booking',
    title: 'Booking confirmed',
    message: `PNR ${booking.pnr}: ${booking.fromName} → ${booking.toName}, seats ${booking.seats.map((s) => s.seatNumber).join(', ')}.`,
    link: `/bookings/${booking._id}`,
  });
  // e-ticket email in the background – a mail failure must never fail the booking
  buildTicketPdf(booking)
    .then((pdf) => email.sendBookingConfirmation(booking, pdf))
    .catch((e) => console.error('[ticket-email]', e.message));
  return booking;
}

/** Applies a captured Razorpay payment (called from the verify endpoint and from the webhook). */
async function handleCaptured({ orderId, paymentId, amountPaise, method, signatureVerified = false }) {
  const payment = await Payment.findOne({ razorpayOrderId: orderId });
  if (!payment) return { handled: false, reason: 'unknown_order' };

  // A *different* payment id arriving for an order that was already paid = duplicate payment -> refund it.
  if (payment.razorpayPaymentId && payment.razorpayPaymentId !== paymentId) {
    addEvent(payment, 'duplicate_payment', paymentId);
    await payment.save();
    await refundRawPayment(paymentId, amountPaise, 'Duplicate payment for the same booking');
    return { handled: true, duplicate: true, booking: await Booking.findById(payment.booking) };
  }

  if (amountPaise != null && Number(amountPaise) !== payment.amountPaise) {
    addEvent(payment, 'amount_mismatch', `${amountPaise} != ${payment.amountPaise}`);
    payment.status = 'failed';
    payment.failureReason = 'Paid amount did not match the booking amount';
    await payment.save();
    await refundRawPayment(paymentId, amountPaise, 'Amount mismatch');
    return { handled: true, mismatch: true };
  }

  const updated = await Payment.findOneAndUpdate(
    { _id: payment._id, $or: [{ razorpayPaymentId: { $exists: false } }, { razorpayPaymentId: null }, { razorpayPaymentId: paymentId }] },
    {
      $set: {
        razorpayPaymentId: paymentId,
        status: payment.status === 'created' || payment.status === 'failed' ? 'captured' : payment.status,
        method: method || payment.method,
        capturedAt: payment.capturedAt || new Date(),
        failureReason: '',
        ...(signatureVerified ? { signatureVerified: true } : {}),
      },
      $push: { events: { type: 'captured', info: paymentId, at: new Date() } },
    },
    { new: true }
  );
  if (!updated) return { handled: false, reason: 'payment_id_conflict' };

  const booking = await confirmBooking(updated.booking, updated);
  return { handled: true, booking, payment: updated };
}

// ---------------------------------------------------------------- client verification
async function verifyAndConfirm(user, { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature }) {
  const payment = await Payment.findOne({ razorpayOrderId: orderId });
  if (!payment || String(payment.user) !== String(user._id)) throw new ApiError(404, 'Payment record not found.');

  if (!verifyPaymentSignature(orderId, paymentId, signature, keySecret())) {
    addEvent(payment, 'signature_failed', paymentId);
    await payment.save();
    throw new ApiError(400, 'Payment verification failed. If money was deducted it will be refunded automatically.');
  }

  // Cross-check amount/method with Razorpay when possible.
  let method;
  let amountPaise;
  try {
    const remote = await getRazorpay().payments.fetch(paymentId);
    method = remote.method;
    amountPaise = remote.amount;
    if (remote.order_id && remote.order_id !== orderId) throw new ApiError(400, 'Payment does not belong to this order.');
    if (!['captured', 'authorized'].includes(remote.status)) {
      return { status: 'pending', message: 'Your payment is still being processed. We will confirm your booking shortly.' };
    }
  } catch (err) {
    if (err.isApiError) throw err;
    // Razorpay API temporarily unreachable: the signature is already proof of payment.
  }

  const result = await handleCaptured({ orderId, paymentId, amountPaise, method, signatureVerified: true });
  const booking = result.booking || (await Booking.findById(payment.booking));
  return { status: booking && booking.status === 'confirmed' ? 'success' : booking ? booking.status : 'pending', booking };
}

/** Records a failed payment attempt reported by the checkout widget. */
async function recordFailure(user, { orderId, reason }) {
  const payment = await Payment.findOne({ razorpayOrderId: orderId, user: user._id });
  if (!payment) throw new ApiError(404, 'Payment record not found.');
  if (payment.status === 'created') {
    addEvent(payment, 'failed_attempt', reason || 'Payment failed');
    payment.failureReason = String(reason || 'Payment failed').slice(0, 200);
    await payment.save();
  }
  return { ok: true };
}

/** Checks Razorpay for payments on this booking's order (pending-payment handling). */
async function reconcileBooking(user, bookingId) {
  const booking = await Booking.findOne({ _id: bookingId, user: user._id });
  if (!booking) throw new ApiError(404, 'Booking not found.');
  if (booking.status === 'confirmed') return { status: 'success', booking };
  if (['cancelled', 'failed'].includes(booking.status)) return { status: booking.status, booking };

  const payment = await Payment.findOne({ booking: booking._id }).sort({ createdAt: -1 });
  if (!payment) return { status: booking.status, booking };
  const remote = await getRazorpay().orders.fetchPayments(payment.razorpayOrderId);
  const paid = (remote.items || []).find((p) => p.status === 'captured' || p.status === 'authorized');
  if (paid) {
    const r = await handleCaptured({ orderId: payment.razorpayOrderId, paymentId: paid.id, amountPaise: paid.amount, method: paid.method });
    const fresh = r.booking || (await Booking.findById(booking._id));
    return { status: fresh.status === 'confirmed' ? 'success' : fresh.status, booking: fresh };
  }
  const failed = (remote.items || []).some((p) => p.status === 'failed');
  return { status: failed ? 'failed_attempt' : 'pending', booking };
}

// ---------------------------------------------------------------- refunds
async function refundRawPayment(paymentId, amountPaise, note) {
  try {
    await getRazorpay().payments.refund(paymentId, { amount: amountPaise, notes: { reason: note } });
  } catch (e) {
    console.error('[refund] raw refund failed:', e.message);
  }
}

/**
 * Issues (or retries) a refund for a captured payment.
 * Never throws: failures are stored on the payment so an admin can retry.
 */
async function issueRefund(payment, amount, { percent = 100, note = '' } = {}) {
  const p = payment.save ? payment : await Payment.findById(payment._id);
  const amt = Math.round(Math.min(amount, p.amount) * 100) / 100;
  p.set('refund.amount', amt);
  p.set('refund.percent', percent);
  p.set('refund.note', note);
  p.set('refund.requestedAt', new Date());
  p.set('refund.status', 'pending');
  if (amt <= 0) {
    p.refund.status = 'not_applicable';
    addEvent(p, 'refund_not_applicable', note);
    await p.save();
    return p;
  }
  p.status = 'refund_pending';

  const isSeeded = p.seeded || /^order_(seed|demo)/.test(String(p.razorpayOrderId));
  if (isSeeded) {
    p.refund.status = 'processed';
    p.refund.processedAt = new Date();
    p.status = amt >= p.amount ? 'refunded' : 'partially_refunded';
    await p.save();
    return p;
  }

  try {
    const r = await getRazorpay().payments.refund(p.razorpayPaymentId, {
      amount: Math.round(amt * 100),
      speed: 'normal',
      notes: { reason: note.slice(0, 200), bookingId: String(p.booking) },
    });
    p.refund.razorpayRefundId = r.id;
    if (r.status === 'processed') {
      p.refund.status = 'processed';
      p.refund.processedAt = new Date();
      p.status = amt >= p.amount ? 'refunded' : 'partially_refunded';
    }
    addEvent(p, 'refund_initiated', r.id);
  } catch (err) {
    const msg = (err && err.error && err.error.description) || err.message || 'Refund failed';
    p.refund.status = 'failed';
    p.refund.note = `${note ? `${note} | ` : ''}Gateway error: ${msg}`.slice(0, 300);
    addEvent(p, 'refund_failed', msg);
    console.error('[refund] failed:', msg);
  }
  await p.save();
  return p;
}

/** Cancels a confirmed booking, releases the seats and starts the refund. */
async function cancelBooking(booking, { by, reason = '', fullRefund = false }) {
  if (booking.status !== 'confirmed') throw new ApiError(409, 'Only confirmed bookings can be cancelled.');
  if (booking.departureAt <= new Date() && by !== 'admin') {
    throw new ApiError(400, 'This bus has already departed, so the booking can no longer be cancelled.');
  }

  const claimed = await Booking.findOneAndUpdate(
    { _id: booking._id, status: 'confirmed' },
    { $set: { status: 'cancelled' } },
    { new: true }
  );
  if (!claimed) throw new ApiError(409, 'This booking was already cancelled.');

  const percent = fullRefund ? 100 : refundPercent(claimed.departureAt);
  const amount = fullRefund ? claimed.fare.total : refundAmount(claimed.fare, percent);
  claimed.cancellation = {
    cancelledAt: new Date(),
    cancelledBy: by,
    reason,
    refundPercent: percent,
    refundAmount: amount,
  };
  await claimed.save();
  await seatService.releaseBookedSeats(claimed);

  const payment = await Payment.findOne({ booking: claimed._id, status: { $in: ['captured', 'refund_pending'] } });
  if (payment) await issueRefund(payment, amount, { percent, note: reason || `Cancelled by ${by}` });

  await notify(claimed.user, {
    type: 'cancellation',
    title: 'Booking cancelled',
    message: `PNR ${claimed.pnr} cancelled. Refund of ₹${amount} (${percent}%) will be credited in 5–7 working days.`,
    link: `/bookings/${claimed._id}`,
  });
  email.sendCancellation(claimed).catch(() => {});
  return claimed;
}

// ---------------------------------------------------------------- webhook
async function handleWebhook(rawBody, signature) {
  if (!env.razorpay.webhookSecret) throw new ApiError(503, 'Webhook secret is not configured.');
  if (!verifyWebhookSignature(rawBody, signature, env.razorpay.webhookSecret)) {
    throw new ApiError(400, 'Invalid webhook signature.');
  }
  let event;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch (e) {
    throw new ApiError(400, 'Malformed webhook payload.');
  }
  const type = event.event;
  const entity = event.payload && event.payload.payment && event.payload.payment.entity;

  if ((type === 'payment.captured' || type === 'order.paid') && entity) {
    await handleCaptured({ orderId: entity.order_id, paymentId: entity.id, amountPaise: entity.amount, method: entity.method });
  } else if (type === 'payment.failed' && entity) {
    const payment = await Payment.findOne({ razorpayOrderId: entity.order_id });
    if (payment && payment.status === 'created') {
      addEvent(payment, 'payment_failed', entity.error_description || 'failed');
      payment.failureReason = entity.error_description || 'Payment failed';
      await payment.save();
    }
  } else if (type && type.startsWith('refund.')) {
    const refund = event.payload && event.payload.refund && event.payload.refund.entity;
    if (refund) {
      const payment = await Payment.findOne({ razorpayPaymentId: refund.payment_id });
      if (payment) {
        if (type === 'refund.processed') {
          payment.refund.status = 'processed';
          payment.refund.processedAt = new Date();
          payment.refund.razorpayRefundId = refund.id;
          payment.status = payment.refund.amount >= payment.amount ? 'refunded' : 'partially_refunded';
          addEvent(payment, 'refund_processed', refund.id);
          await payment.save();
          await notify(payment.user, { type: 'refund', title: 'Refund processed', message: `₹${payment.refund.amount} has been refunded to your original payment method.`, link: '/bookings' });
        } else if (type === 'refund.failed') {
          payment.refund.status = 'failed';
          addEvent(payment, 'refund_failed', refund.id);
          await payment.save();
        }
      }
    }
  }
  return { received: true };
}

module.exports = {
  getRazorpay,
  setRazorpayClient,
  createOrder,
  demoPay,
  demoPaymentsAvailable,
  verifyAndConfirm,
  recordFailure,
  reconcileBooking,
  handleCaptured,
  handleWebhook,
  issueRefund,
  cancelBooking,
};
