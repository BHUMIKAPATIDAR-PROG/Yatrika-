const crypto = require('crypto');

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

/** Razorpay checkout signature: HMAC_SHA256(order_id + '|' + payment_id, key_secret) */
function verifyPaymentSignature(orderId, paymentId, signature, secret) {
  if (!orderId || !paymentId || !signature || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  return safeEqualHex(expected, signature);
}

/** Razorpay webhook signature: HMAC_SHA256(raw_body, webhook_secret) */
function verifyWebhookSignature(rawBody, signature, secret) {
  if (!rawBody || !signature || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return safeEqualHex(expected, signature);
}

/** Short signature embedded in ticket QR codes so PNRs can't be guessed. */
function ticketSignature(pnr, secret) {
  return crypto.createHmac('sha256', secret).update(`ticket:${pnr}`).digest('hex').slice(0, 16);
}

module.exports = { verifyPaymentSignature, verifyWebhookSignature, ticketSignature, safeEqualHex };
