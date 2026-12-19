const User = require('../models/User');
const City = require('../models/City');
const Route = require('../models/Route');
const Bus = require('../models/Bus');
const Schedule = require('../models/Schedule');
const Seat = require('../models/Seat');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Coupon = require('../models/Coupon');
const Review = require('../models/Review');
const Support = require('../models/Support');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { paginate, escapeRegex } = require('../utils/paginate');
const { istDateString, addDays, isValidDateString } = require('../utils/time');
const { generateForBuses } = require('../services/scheduleService');
const payments = require('../services/paymentService');
const cloud = require('../services/cloudinaryService');
const email = require('../services/emailService');
const { notify } = require('../services/notificationService');
const { refreshBusRating } = require('./miscController');

const ok = (res, data = {}, status = 200) => res.status(status).json({ success: true, ...data });
const rx = (s) => new RegExp(escapeRegex(s), 'i');
const IST = '+05:30';

/** Pick only allowed keys from the request body. */
const pick = (body, keys) => keys.reduce((o, k) => (body[k] !== undefined ? { ...o, [k]: body[k] } : o), {});

// ============================================================ dashboard
exports.dashboard = asyncHandler(async (req, res) => {
  const today = istDateString();
  const monthStart = `${today.slice(0, 8)}01`;
  const start30 = addDays(today, -29);
  const startDate = new Date(`${start30}T00:00:00${IST}`);
  const todayStart = new Date(`${today}T00:00:00${IST}`);
  const monthStartDate = new Date(`${monthStart}T00:00:00${IST}`);
  const sumRevenue = (from) => [
    { $match: { status: 'confirmed', confirmedAt: { $gte: from } } },
    { $group: { _id: null, revenue: { $sum: '$fare.total' }, count: { $sum: 1 }, seats: { $sum: { $size: '$seats' } } } },
  ];

  const [users, buses, routes, schedulesToday, todayAgg, monthAgg, daily, statusRows, topRoutes, topOperators, recent, pendingRefunds, openSupport] =
    await Promise.all([
      User.countDocuments({ role: 'user', isActive: true }),
      Bus.countDocuments({ active: true }),
      Route.countDocuments({ active: true }),
      Schedule.countDocuments({ date: today, status: 'scheduled' }),
      Booking.aggregate(sumRevenue(todayStart)),
      Booking.aggregate(sumRevenue(monthStartDate)),
      Booking.aggregate([
        { $match: { status: 'confirmed', confirmedAt: { $gte: startDate } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$confirmedAt', timezone: '+05:30' } },
            revenue: { $sum: '$fare.total' },
            bookings: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Booking.aggregate([
        { $match: { status: 'confirmed' } },
        { $group: { _id: { f: '$fromName', t: '$toName' }, bookings: { $sum: 1 }, revenue: { $sum: '$fare.total' } } },
        { $sort: { bookings: -1 } },
        { $limit: 6 },
      ]),
      Booking.aggregate([
        { $match: { status: 'confirmed' } },
        { $group: { _id: '$operatorName', bookings: { $sum: 1 }, revenue: { $sum: '$fare.total' } } },
        { $sort: { revenue: -1 } },
        { $limit: 6 },
      ]),
      Booking.find({ status: { $in: ['confirmed', 'cancelled'] } }).sort({ createdAt: -1 }).limit(8).populate('user', 'name').lean(),
      Payment.countDocuments({ 'refund.status': { $in: ['pending', 'failed'] } }),
      Support.countDocuments({ status: { $ne: 'resolved' } }),
    ]);

  // fill missing days with zero
  const byDay = new Map(daily.map((d) => [d._id, d]));
  const series = Array.from({ length: 30 }, (_, i) => {
    const date = addDays(start30, i);
    const d = byDay.get(date);
    return { date, revenue: d ? Math.round(d.revenue) : 0, bookings: d ? d.bookings : 0 };
  });

  const pick0 = (a) => a[0] || { revenue: 0, count: 0, seats: 0 };
  ok(res, {
    totals: { users, buses, routes, schedulesToday, pendingRefunds, openSupport },
    today: pick0(todayAgg),
    month: pick0(monthAgg),
    series,
    statusBreakdown: statusRows.map((s) => ({ status: s._id, count: s.count })),
    topRoutes: topRoutes.map((r) => ({ route: `${r._id.f} → ${r._id.t}`, bookings: r.bookings, revenue: Math.round(r.revenue) })),
    topOperators: topOperators.map((r) => ({ operator: r._id, bookings: r.bookings, revenue: Math.round(r.revenue) })),
    recent,
  });
});

// ============================================================ cities
exports.listCities = asyncHandler(async (req, res) => {
  const filter = req.query.q ? { name: rx(req.query.q) } : {};
  ok(res, await paginate(City.find(filter).sort({ name: 1 }).lean(), req, { defaultLimit: 50 }));
});
exports.createCity = asyncHandler(async (req, res) => {
  const city = await City.create(pick(req.body, ['name', 'state', 'lat', 'lng', 'popular', 'tagline', 'active']));
  ok(res, { message: 'City added.', item: city }, 201);
});
exports.updateCity = asyncHandler(async (req, res) => {
  const city = await City.findByIdAndUpdate(req.params.id, pick(req.body, ['name', 'state', 'lat', 'lng', 'popular', 'tagline', 'active']), { new: true, runValidators: true });
  if (!city) throw new ApiError(404, 'City not found.');
  ok(res, { message: 'City updated.', item: city });
});
exports.deleteCity = asyncHandler(async (req, res) => {
  if (await Route.exists({ $or: [{ from: req.params.id }, { to: req.params.id }] })) {
    throw new ApiError(409, 'This city is used by routes. Deactivate it instead of deleting.');
  }
  await City.findByIdAndDelete(req.params.id);
  ok(res, { message: 'City deleted.' });
});

// ============================================================ routes
exports.listRoutes = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.q) filter.$or = [{ fromName: rx(req.query.q) }, { toName: rx(req.query.q) }];
  ok(res, await paginate(Route.find(filter).sort({ fromName: 1, toName: 1 }).lean(), req));
});
exports.createRoute = asyncHandler(async (req, res) => {
  const { from, to, distanceKm, typicalDurationMin, popular, active } = req.body;
  const [a, b] = await Promise.all([City.findById(from), City.findById(to)]);
  if (!a || !b) throw new ApiError(400, 'Choose valid source and destination cities.');
  const route = await Route.create({ from: a._id, to: b._id, fromName: a.name, toName: b.name, distanceKm, typicalDurationMin, popular, active });
  ok(res, { message: 'Route created.', item: route }, 201);
});
exports.updateRoute = asyncHandler(async (req, res) => {
  const route = await Route.findById(req.params.id);
  if (!route) throw new ApiError(404, 'Route not found.');
  Object.assign(route, pick(req.body, ['distanceKm', 'typicalDurationMin', 'popular', 'active']));
  await route.save();
  ok(res, { message: 'Route updated.', item: route });
});
exports.deleteRoute = asyncHandler(async (req, res) => {
  if (await Bus.exists({ route: req.params.id })) throw new ApiError(409, 'Buses are assigned to this route. Deactivate it instead.');
  await Route.findByIdAndDelete(req.params.id);
  ok(res, { message: 'Route deleted.' });
});

// ============================================================ buses
const BUS_FIELDS = ['name', 'busNumber', 'operator', 'route', 'busType', 'isAC', 'layout', 'departureTime', 'durationMin', 'basePrice', 'boardingPoints', 'droppingPoints', 'amenities', 'active'];
const normaliseBus = (body) => {
  const data = pick(body, BUS_FIELDS);
  if (data.busType) data.layout = data.busType === 'Seater' ? 'seater' : 'sleeper';
  if (typeof data.amenities === 'string') data.amenities = data.amenities.split(',').map((s) => s.trim()).filter(Boolean);
  return data;
};
exports.listBuses = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.q) filter.$or = [{ name: rx(req.query.q) }, { busNumber: rx(req.query.q) }, { 'operator.name': rx(req.query.q) }];
  if (req.query.route) filter.route = req.query.route;
  ok(res, await paginate(Bus.find(filter).sort({ createdAt: -1 }).populate('route', 'fromName toName').lean(), req));
});
exports.getBus = asyncHandler(async (req, res) => {
  const bus = await Bus.findById(req.params.id).populate('route', 'fromName toName').lean();
  if (!bus) throw new ApiError(404, 'Bus not found.');
  ok(res, { item: bus });
});
exports.createBus = asyncHandler(async (req, res) => {
  const data = normaliseBus(req.body);
  if (!(await Route.exists({ _id: data.route }))) throw new ApiError(400, 'Choose a valid route.');
  const bus = await Bus.create(data);
  await generateForBuses([bus.toObject()], Array.from({ length: 3 }, (_, i) => addDays(istDateString(), i)));
  ok(res, { message: 'Bus created and schedules generated for the next 3 days.', item: bus }, 201);
});
exports.updateBus = asyncHandler(async (req, res) => {
  const bus = await Bus.findByIdAndUpdate(req.params.id, normaliseBus(req.body), { new: true, runValidators: true });
  if (!bus) throw new ApiError(404, 'Bus not found.');
  ok(res, { message: 'Bus updated. Changes apply to schedules created from now on.', item: bus });
});
exports.deleteBus = asyncHandler(async (req, res) => {
  const bus = await Bus.findById(req.params.id);
  if (!bus) throw new ApiError(404, 'Bus not found.');
  const future = await Booking.countDocuments({ bus: bus._id, status: 'confirmed', departureAt: { $gt: new Date() } });
  if (future) throw new ApiError(409, `${future} upcoming booking(s) exist for this bus. Cancel them or deactivate the bus instead.`);
  await Promise.all(bus.photos.map((p) => cloud.destroy(p.publicId)));
  const scheds = await Schedule.find({ bus: bus._id }).select('_id').lean();
  await Seat.deleteMany({ schedule: { $in: scheds.map((s) => s._id) }, status: { $ne: 'booked' } });
  await Schedule.updateMany({ bus: bus._id }, { status: 'cancelled' });
  bus.active = false;
  await bus.save();
  ok(res, { message: 'Bus removed from sale. Past bookings are preserved.' });
});
exports.uploadBusPhotos = asyncHandler(async (req, res) => {
  const bus = await Bus.findById(req.params.id);
  if (!bus) throw new ApiError(404, 'Bus not found.');
  const files = req.files || [];
  const urlFromBody = req.body && req.body.url;
  if (!files.length && !urlFromBody) throw new ApiError(400, 'Choose an image to upload or provide an image URL.');
  if (bus.photos.length + files.length > 8) throw new ApiError(400, 'A bus can have up to 8 photos.');
  for (const f of files) {
    // eslint-disable-next-line no-await-in-loop
    const r = await cloud.uploadBuffer(f.buffer);
    bus.photos.push({ url: r.secure_url, publicId: r.public_id });
  }
  if (urlFromBody) {
    if (!/^https:\/\/.+/i.test(urlFromBody)) throw new ApiError(400, 'Image URL must start with https://');
    bus.photos.push({ url: urlFromBody, publicId: '' });
  }
  await bus.save();
  ok(res, { message: 'Photo(s) added.', item: bus });
});
exports.deleteBusPhoto = asyncHandler(async (req, res) => {
  const bus = await Bus.findById(req.params.id);
  if (!bus) throw new ApiError(404, 'Bus not found.');
  const photo = bus.photos.id(req.params.photoId);
  if (!photo) throw new ApiError(404, 'Photo not found.');
  await cloud.destroy(photo.publicId);
  photo.deleteOne();
  await bus.save();
  ok(res, { message: 'Photo removed.', item: bus });
});

// ============================================================ schedules
exports.listSchedules = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.date && isValidDateString(req.query.date)) filter.date = req.query.date;
  if (req.query.route) filter.route = req.query.route;
  if (req.query.status) filter.status = req.query.status;
  const result = await paginate(
    Schedule.find(filter).sort({ departureAt: 1 }).populate('bus', 'name busNumber operator.name busType').populate('route', 'fromName toName').lean(),
    req
  );
  const ids = result.items.map((s) => s._id);
  const rows = await Seat.aggregate([{ $match: { schedule: { $in: ids } } }, { $group: { _id: { s: '$schedule', st: '$status' }, c: { $sum: 1 } } }]);
  const map = new Map();
  rows.forEach((r) => {
    const k = String(r._id.s);
    map.set(k, { ...(map.get(k) || {}), [r._id.st]: r.c });
  });
  result.items = result.items.map((s) => ({ ...s, seatStats: map.get(String(s._id)) || {} }));
  ok(res, result);
});
exports.generateSchedules = asyncHandler(async (req, res) => {
  const { from, to, busId } = req.body;
  if (!isValidDateString(from) || !isValidDateString(to) || to < from) throw new ApiError(400, 'Choose a valid date range.');
  const dates = [];
  for (let d = from; d <= to && dates.length <= 31; d = addDays(d, 1)) dates.push(d);
  if (dates.length > 31) throw new ApiError(400, 'You can generate at most 31 days at a time.');
  const filter = { active: true };
  if (busId) filter._id = busId;
  const buses = await Bus.find(filter).lean();
  const created = await generateForBuses(buses, dates);
  ok(res, { message: `${created} schedule(s) created.`, created });
});
exports.updateSchedule = asyncHandler(async (req, res) => {
  const schedule = await Schedule.findById(req.params.id);
  if (!schedule) throw new ApiError(404, 'Schedule not found.');
  if (req.body.status === 'cancelled') {
    const booked = await Booking.find({ schedule: schedule._id, status: 'confirmed' });
    for (const b of booked) {
      // eslint-disable-next-line no-await-in-loop
      await payments.cancelBooking(b, { by: 'admin', reason: 'Trip cancelled by operator', fullRefund: true });
    }
    schedule.status = 'cancelled';
    await schedule.save();
    return ok(res, { message: `Trip cancelled. ${booked.length} booking(s) refunded in full.`, item: schedule });
  }
  if (req.body.status === 'scheduled') schedule.status = 'scheduled';
  if (req.body.priceMultiplier) schedule.priceMultiplier = Number(req.body.priceMultiplier);
  await schedule.save();
  return ok(res, { message: 'Schedule updated.', item: schedule });
});

// ============================================================ bookings
exports.listBookings = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  else filter.status = { $in: ['confirmed', 'cancelled', 'failed'] };
  if (req.query.date && isValidDateString(req.query.date)) filter.journeyDate = req.query.date;
  if (req.query.q) {
    const q = String(req.query.q).trim();
    filter.$or = [{ pnr: q.toUpperCase() }, { fromName: rx(q) }, { toName: rx(q) }, { 'contact.email': rx(q) }, { 'contact.mobile': rx(q) }, { 'seats.passenger.name': rx(q) }];
  }
  ok(res, await paginate(Booking.find(filter).sort({ createdAt: -1 }).populate('user', 'name email').lean(), req));
});
exports.getBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id).populate('user', 'name email mobile').lean();
  if (!booking) throw new ApiError(404, 'Booking not found.');
  const payment = await Payment.findOne({ booking: booking._id }).sort({ createdAt: -1 }).lean();
  ok(res, { booking, payment });
});
exports.cancelBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new ApiError(404, 'Booking not found.');
  const cancelled = await payments.cancelBooking(booking, {
    by: 'admin',
    reason: req.body.reason || 'Cancelled by admin',
    fullRefund: Boolean(req.body.fullRefund),
  });
  ok(res, { message: 'Booking cancelled.', booking: cancelled });
});
exports.boardPassenger = asyncHandler(async (req, res) => {
  const booking = await Booking.findOne({ pnr: String(req.params.pnr).toUpperCase() });
  if (!booking || booking.status !== 'confirmed') throw new ApiError(404, 'No confirmed booking found for this PNR.');
  if (booking.boardedAt) throw new ApiError(409, 'This ticket was already used for boarding.');
  booking.boardedAt = new Date();
  await booking.save();
  ok(res, { message: `PNR ${booking.pnr} marked as boarded.`, booking });
});

// ============================================================ payments & refunds
exports.listPayments = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.q) filter.$or = [{ razorpayOrderId: rx(req.query.q) }, { razorpayPaymentId: rx(req.query.q) }];
  const result = await paginate(
    Payment.find(filter).sort({ createdAt: -1 }).populate('user', 'name email').populate('booking', 'pnr fromName toName').lean(),
    req
  );
  ok(res, result);
});
exports.listRefunds = asyncHandler(async (req, res) => {
  const filter = { 'refund.status': { $in: ['pending', 'processed', 'failed'] } };
  if (req.query.status) filter['refund.status'] = req.query.status;
  const result = await paginate(
    Payment.find(filter).sort({ 'refund.requestedAt': -1 }).populate('user', 'name email').populate('booking', 'pnr fromName toName cancellation').lean(),
    req
  );
  ok(res, result);
});
exports.retryRefund = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id);
  if (!payment || !['pending', 'failed'].includes(payment.refund.status)) throw new ApiError(400, 'This refund cannot be retried.');
  const updated = await payments.issueRefund(payment, payment.refund.amount, { percent: payment.refund.percent, note: payment.refund.note || 'Retry by admin' });
  ok(res, { message: updated.refund.status === 'failed' ? `Refund failed: ${updated.refund.note}` : 'Refund submitted to the gateway.', item: updated });
});
exports.markRefundProcessed = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id);
  if (!payment || payment.refund.status === 'processed' || payment.refund.status === 'none') throw new ApiError(400, 'Nothing to mark.');
  payment.refund.status = 'processed';
  payment.refund.processedAt = new Date();
  payment.refund.note = `${payment.refund.note || ''} | Marked processed manually by ${req.user.email}`.slice(0, 300);
  payment.status = payment.refund.amount >= payment.amount ? 'refunded' : 'partially_refunded';
  await payment.save();
  await notify(payment.user, { type: 'refund', title: 'Refund processed', message: `₹${payment.refund.amount} has been refunded to your original payment method.`, link: '/bookings' });
  ok(res, { message: 'Refund marked as processed.', item: payment });
});

// ============================================================ coupons
const COUPON_FIELDS = ['code', 'title', 'description', 'type', 'value', 'maxDiscount', 'minAmount', 'validFrom', 'validTo', 'usageLimit', 'perUserLimit', 'showOnHome', 'active'];
exports.listCoupons = asyncHandler(async (req, res) => ok(res, await paginate(Coupon.find().sort({ createdAt: -1 }).lean(), req)));
exports.createCoupon = asyncHandler(async (req, res) => ok(res, { message: 'Coupon created.', item: await Coupon.create(pick(req.body, COUPON_FIELDS)) }, 201));
exports.updateCoupon = asyncHandler(async (req, res) => {
  const c = await Coupon.findById(req.params.id);
  if (!c) throw new ApiError(404, 'Coupon not found.');
  Object.assign(c, pick(req.body, COUPON_FIELDS));
  await c.save();
  ok(res, { message: 'Coupon updated.', item: c });
});
exports.deleteCoupon = asyncHandler(async (req, res) => {
  await Coupon.findByIdAndDelete(req.params.id);
  ok(res, { message: 'Coupon deleted.' });
});

// ============================================================ reviews
exports.listReviews = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.visible) filter.visible = req.query.visible === 'true';
  ok(res, await paginate(Review.find(filter).sort({ createdAt: -1 }).populate('user', 'name').populate('bus', 'name operator.name').lean(), req));
});
exports.updateReview = asyncHandler(async (req, res) => {
  const r = await Review.findByIdAndUpdate(req.params.id, pick(req.body, ['visible', 'featured']), { new: true });
  if (!r) throw new ApiError(404, 'Review not found.');
  await refreshBusRating(r.bus);
  ok(res, { message: 'Review updated.', item: r });
});
exports.deleteReview = asyncHandler(async (req, res) => {
  const r = await Review.findByIdAndDelete(req.params.id);
  if (r) await refreshBusRating(r.bus);
  ok(res, { message: 'Review deleted.' });
});

// ============================================================ support
exports.listSupport = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  ok(res, await paginate(Support.find(filter).sort({ updatedAt: -1 }).lean(), req));
});
exports.replySupport = asyncHandler(async (req, res) => {
  const t = await Support.findById(req.params.id);
  if (!t) throw new ApiError(404, 'Request not found.');
  t.replies.push({ by: 'admin', name: req.user.name, message: req.body.message });
  if (t.status === 'open') t.status = 'in_progress';
  await t.save();
  email.sendSupportReply(t, req.body.message).catch(() => {});
  if (t.user) await notify(t.user, { type: 'support', title: 'Support replied', message: `New reply on “${t.subject}”.`, link: '/support' });
  ok(res, { message: 'Reply sent.', item: t });
});
exports.updateSupport = asyncHandler(async (req, res) => {
  if (!['open', 'in_progress', 'resolved'].includes(req.body.status)) throw new ApiError(400, 'Invalid status.');
  const t = await Support.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
  if (!t) throw new ApiError(404, 'Request not found.');
  ok(res, { message: 'Status updated.', item: t });
});

// ============================================================ users
exports.listUsers = asyncHandler(async (req, res) => {
  const filter = { role: 'user' };
  if (req.query.q) filter.$or = [{ name: rx(req.query.q) }, { email: rx(req.query.q) }, { mobile: rx(req.query.q) }];
  const result = await paginate(User.find(filter).sort({ createdAt: -1 }).lean(), req);
  const counts = await Booking.aggregate([
    { $match: { user: { $in: result.items.map((u) => u._id) }, status: 'confirmed' } },
    { $group: { _id: '$user', bookings: { $sum: 1 }, spent: { $sum: '$fare.total' } } },
  ]);
  const map = new Map(counts.map((c) => [String(c._id), c]));
  result.items = result.items.map((u) => {
    const c = map.get(String(u._id));
    delete u.password;
    return { ...u, bookings: c ? c.bookings : 0, spent: c ? Math.round(c.spent) : 0 };
  });
  ok(res, result);
});
exports.setUserBlocked = asyncHandler(async (req, res) => {
  const u = await User.findOne({ _id: req.params.id, role: 'user' });
  if (!u) throw new ApiError(404, 'User not found.');
  u.isBlocked = Boolean(req.body.blocked);
  await u.save();
  ok(res, { message: u.isBlocked ? 'User blocked.' : 'User unblocked.' });
});

// ============================================================ reports
exports.report = asyncHandler(async (req, res) => {
  const to = isValidDateString(req.query.to) ? req.query.to : istDateString();
  const from = isValidDateString(req.query.from) ? req.query.from : addDays(to, -29);
  const groupBy = ['day', 'route', 'operator'].includes(req.query.groupBy) ? req.query.groupBy : 'day';
  const match = {
    status: { $in: ['confirmed', 'cancelled'] },
    confirmedAt: { $gte: new Date(`${from}T00:00:00${IST}`), $lt: new Date(`${addDays(to, 1)}T00:00:00${IST}`) },
  };
  const keyExpr = {
    day: { $dateToString: { format: '%Y-%m-%d', date: '$confirmedAt', timezone: '+05:30' } },
    route: { $concat: ['$fromName', ' → ', '$toName'] },
    operator: '$operatorName',
  }[groupBy];

  const rows = await Booking.aggregate([
    { $match: match },
    {
      $group: {
        _id: keyExpr,
        bookings: { $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, 1, 0] } },
        cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
        seats: { $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, { $size: '$seats' }, 0] } },
        revenue: { $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, '$fare.total', 0] } },
        refunds: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, { $ifNull: ['$cancellation.refundAmount', 0] }, 0] } },
      },
    },
    { $sort: groupBy === 'day' ? { _id: 1 } : { revenue: -1 } },
  ]);
  const data = rows.map((r) => ({
    key: r._id,
    bookings: r.bookings,
    cancelled: r.cancelled,
    seats: r.seats,
    revenue: Math.round(r.revenue * 100) / 100,
    refunds: Math.round(r.refunds * 100) / 100,
  }));

  if (req.query.format === 'csv') {
    const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [['Group', 'Bookings', 'Cancelled', 'Seats', 'Revenue (INR)', 'Refunds (INR)'].join(',')]
      .concat(data.map((r) => [esc(r.key), r.bookings, r.cancelled, r.seats, r.revenue, r.refunds].join(',')))
      .join('\n');
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="yatrika-report-${groupBy}-${from}_to_${to}.csv"` });
    return res.send(csv);
  }
  const totals = data.reduce(
    (t, r) => ({ bookings: t.bookings + r.bookings, cancelled: t.cancelled + r.cancelled, seats: t.seats + r.seats, revenue: t.revenue + r.revenue, refunds: t.refunds + r.refunds }),
    { bookings: 0, cancelled: 0, seats: 0, revenue: 0, refunds: 0 }
  );
  return ok(res, { from, to, groupBy, rows: data, totals });
});
