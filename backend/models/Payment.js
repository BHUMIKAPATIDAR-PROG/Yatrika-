const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    razorpayOrderId: { type: String, required: true, unique: true },
    // unique + sparse => one Razorpay payment id can only ever be attached to one record
    razorpayPaymentId: { type: String, unique: true, sparse: true },
    amount: { type: Number, required: true }, // INR
    amountPaise: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    status: {
      type: String,
      enum: ['created', 'failed', 'captured', 'refund_pending', 'refunded', 'partially_refunded'],
      default: 'created',
      index: true,
    },
    method: { type: String, default: '' }, // upi | card | netbanking | wallet ...
    failureReason: { type: String, default: '' },
    signatureVerified: { type: Boolean, default: false },
    capturedAt: Date,
    refund: {
      status: {
        type: String,
        enum: ['none', 'pending', 'processed', 'failed', 'not_applicable'],
        default: 'none',
      },
      amount: { type: Number, default: 0 },
      percent: { type: Number, default: 0 },
      razorpayRefundId: String,
      requestedAt: Date,
      processedAt: Date,
      note: String,
    },
    events: {
      type: [{ type: { type: String }, at: { type: Date, default: Date.now }, info: String }],
      default: [],
    },
    seeded: { type: Boolean, default: false },
  },
  { timestamps: true }
);

paymentSchema.index({ 'refund.status': 1 });
paymentSchema.index({ createdAt: -1 });

module.exports = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);
