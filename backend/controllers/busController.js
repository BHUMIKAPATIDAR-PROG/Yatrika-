const City = require('../models/City');
const Route = require('../models/Route');
const Bus = require('../models/Bus');
const Schedule = require('../models/Schedule');
const Review = require('../models/Review');
const Coupon = require('../models/Coupon');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { searchBuses } = require('../services/searchService');
const { getSeatMap } = require('../services/seatService');
const { ensureSchedulesForRoute } = require('../services/scheduleService');
const { POLICY } = require('../utils/refundPolicy');
const { istDateString, addDays } = require('../utils/time');

exports.cities = asyncHandler(async (req, res) => {
  const cities = await City.find({ active: true }).sort({ name: 1 }).select('name state popular tagline').lean();
  res.json({ success: true, cities });
});

/** Everything the home page needs in one request. */
exports.home = asyncHandler(async (req, res) => {
  const now = new Date();
  const [popularCities, popularRoutes, coupons, reviews, counts] = await Promise.all([
    City.find({ active: true, popular: true }).sort({ name: 1 }).limit(8).select('name state tagline').lean(),
    Route.find({ active: true, popular: true }).sort({ distanceKm: 1 }).limit(8).select('fromName toName distanceKm typicalDurationMin').lean(),
    Coupon.find({ active: true, showOnHome: true, validTo: { $gt: now }, validFrom: { $lte: now } })
      .sort({ value: -1 })
      .limit(6)
      .select('code title description type value maxDiscount minAmount validTo')
      .lean(),
    Review.find({ visible: true, featured: true })
      .sort({ createdAt: -1 })
      .limit(6)
      .populate('user', 'name')
      .populate({ path: 'bus', select: 'name route', populate: { path: 'route', select: 'fromName toName' } })
      .lean(),
    Promise.all([Bus.countDocuments({ active: true }), Route.countDocuments({ active: true }), City.countDocuments({ active: true })]),
  ]);

  // starting price for each popular route
  const prices = await Bus.aggregate([
    { $match: { active: true, route: { $in: popularRoutes.map((r) => r._id) } } },
    { $group: { _id: '$route', from: { $min: '$basePrice' } } },
  ]);
  const priceMap = new Map(prices.map((p) => [String(p._id), p.from]));

  res.json({
    success: true,
    popularCities,
    popularRoutes: popularRoutes.map((r) => ({ ...r, startingPrice: priceMap.get(String(r._id)) || null })),
    coupons,
    reviews: reviews.map((r) => ({
      _id: r._id,
      rating: r.rating,
      title: r.title,
      comment: r.comment,
      name: r.user ? r.user.name : 'Traveller',
      trip: r.bus && r.bus.route ? `${r.bus.route.fromName} → ${r.bus.route.toName}` : '',
      createdAt: r.createdAt,
    })),
    stats: { buses: counts[0], routes: counts[1], cities: counts[2] },
  });
});

exports.search = asyncHandler(async (req, res) => {
  const result = await searchBuses(req.validatedQuery);
  res.json({ success: true, ...result });
});

/** Full details of one trip: bus, operator, photos, facilities, points, policy, seat map, reviews summary. */
exports.scheduleDetails = asyncHandler(async (req, res) => {
  const schedule = await Schedule.findById(req.params.scheduleId).populate('route', 'fromName toName distanceKm').lean();
  if (!schedule) throw new ApiError(404, 'Trip not found.');
  const bus = await Bus.findById(schedule.bus).lean();
  if (!bus) throw new ApiError(404, 'Bus not found.');

  const seats = await getSeatMap(schedule._id, req.user && req.user._id);
  const minutes = (base, off) => new Date(new Date(base).getTime() + off * 60000);

  const [reviews, ratingRows] = await Promise.all([
    Review.find({ bus: bus._id, visible: true }).sort({ createdAt: -1 }).limit(10).populate('user', 'name').lean(),
    Review.aggregate([{ $match: { bus: bus._id, visible: true } }, { $group: { _id: '$rating', count: { $sum: 1 } } }]),
  ]);
  const distribution = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: (ratingRows.find((r) => r._id === star) || {}).count || 0,
  }));

  res.json({
    success: true,
    schedule: {
      _id: schedule._id,
      date: schedule.date,
      departureAt: schedule.departureAt,
      arrivalAt: schedule.arrivalAt,
      status: schedule.status,
      route: schedule.route,
    },
    bus: {
      _id: bus._id,
      name: bus.name,
      busNumber: bus.busNumber,
      busType: bus.busType,
      isAC: bus.isAC,
      layout: bus.layout,
      durationMin: bus.durationMin,
      amenities: bus.amenities,
      photos: bus.photos,
      rating: bus.rating,
      ratingCount: bus.ratingCount,
      operator: bus.operator,
    },
    boardingPoints: bus.boardingPoints.map((p) => ({ _id: p._id, name: p.name, landmark: p.landmark, time: minutes(schedule.departureAt, p.offsetMin) })),
    droppingPoints: bus.droppingPoints.map((p) => ({ _id: p._id, name: p.name, landmark: p.landmark, time: minutes(schedule.arrivalAt, p.offsetMin) })),
    seats,
    cancellationPolicy: POLICY.map((p) => ({ label: p.label, refundPercent: p.percent })),
    reviews: reviews.map((r) => ({
      _id: r._id,
      rating: r.rating,
      title: r.title,
      comment: r.comment,
      name: r.user ? r.user.name : 'Traveller',
      createdAt: r.createdAt,
    })),
    ratingDistribution: distribution,
  });
});

/** Useful for the search page "next/previous day" strip – only checks that the route exists. */
exports.routeExists = asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  const route = await Route.findOne({ fromName: new RegExp(`^${String(from).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), toName: new RegExp(`^${String(to).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), active: true }).lean();
  if (route) await ensureSchedulesForRoute(route._id, istDateString());
  res.json({ success: true, exists: Boolean(route), today: istDateString(), max: addDays(istDateString(), 90) });
});
