const { z } = require('zod');

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const mobile = z
  .string({ required_error: 'Mobile number is required' })
  .trim()
  .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number');
const email = z
  .string({ required_error: 'Email is required' })
  .trim()
  .toLowerCase()
  .email('Enter a valid email address');
const password = z
  .string({ required_error: 'Password is required' })
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password is too long')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');
const name = z.string().trim().min(2, 'Name must be at least 2 characters').max(80, 'Name is too long');
const gender = z.enum(['male', 'female', 'other'], { errorMap: () => ({ message: 'Select a gender' }) });
const age = z.coerce.number({ invalid_type_error: 'Enter a valid age' }).int().min(1, 'Age must be at least 1').max(120, 'Enter a valid age');
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD');

const passenger = z.object({ name, age, gender });

const schemas = {
  register: z.object({ name, email, mobile, password }),
  login: z.object({ email, password: z.string().min(1, 'Password is required') }),
  forgot: z.object({ email }),
  reset: z.object({ password }),
  updateProfile: z.object({
    name,
    mobile,
    gender: z.enum(['male', 'female', 'other', '']).optional(),
    dob: z.string().optional().nullable(),
  }),
  changePassword: z.object({ currentPassword: z.string().min(1, 'Current password is required'), newPassword: password }),
  deleteAccount: z.object({ password: z.string().min(1, 'Password is required') }),
  savedPassenger: passenger,

  search: z.object({
    from: z.string().trim().min(1, 'Choose where you are travelling from'),
    to: z.string().trim().min(1, 'Choose your destination'),
    date: dateStr,
    ac: z.enum(['true', 'false']).optional(),
    types: z
      .string()
      .optional()
      .transform((v) => (v ? v.split(',').filter(Boolean) : [])),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    depart: z
      .string()
      .optional()
      .transform((v) => (v ? v.split(',').filter(Boolean) : [])),
    arrive: z
      .string()
      .optional()
      .transform((v) => (v ? v.split(',').filter(Boolean) : [])),
    minRating: z.coerce.number().min(0).max(5).optional(),
    sort: z.enum(['price', 'departure', 'duration', 'rating']).optional(),
  }),

  lockSeats: z.object({
    scheduleId: objectId,
    seats: z.array(z.string().trim().min(1).max(6)).min(1, 'Select at least one seat').max(10),
  }),
  createBooking: z.object({
    scheduleId: objectId,
    boardingPointId: objectId,
    droppingPointId: objectId,
    couponCode: z.string().trim().max(30).optional().or(z.literal('')),
    contact: z.object({
      mobile,
      email,
      emergencyName: z.string().trim().max(80).optional().default(''),
      emergencyMobile: z.union([mobile, z.literal('')]).optional().default(''),
    }),
    passengers: z.array(passenger.extend({ seatNumber: z.string().trim().min(1) })).min(1).max(10),
  }),
  cancelBooking: z.object({ reason: z.string().trim().max(200).optional().default('') }),
  createOrder: z.object({ bookingId: objectId }),
  demoPay: z.object({ bookingId: objectId, method: z.enum(['upi', 'card', 'netbanking']).optional() }),
  verifyPayment: z.object({
    razorpay_order_id: z.string().min(5),
    razorpay_payment_id: z.string().min(5),
    razorpay_signature: z.string().min(10),
  }),
  paymentFailed: z.object({ orderId: z.string().min(5), reason: z.string().max(300).optional() }),
  validateCoupon: z.object({ code: z.string().trim().min(1, 'Enter a coupon code').max(30), amount: z.coerce.number().min(0) }),
  review: z.object({
    bookingId: objectId,
    rating: z.coerce.number().int().min(1, 'Choose a rating').max(5),
    title: z.string().trim().max(100).optional().default(''),
    comment: z.string().trim().max(1000).optional().default(''),
  }),
  support: z.object({
    name,
    email,
    mobile: z.union([mobile, z.literal('')]).optional().default(''),
    category: z.enum(['booking', 'payment', 'refund', 'cancellation', 'bus', 'account', 'other']).default('other'),
    subject: z.string().trim().min(4, 'Subject is too short').max(140),
    message: z.string().trim().min(10, 'Please describe your issue in a few words').max(3000),
    pnr: z.string().trim().max(20).optional().default(''),
  }),
  supportReply: z.object({ message: z.string().trim().min(2, 'Message is required').max(3000) }),
};

module.exports = { schemas, z, objectId, dateStr, mobile, email };
