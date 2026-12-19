const Route = require('../models/Route');
const Schedule = require('../models/Schedule');
const Seat = require('../models/Seat');
const ApiError = require('../utils/ApiError');
const { escapeRegex } = require('../utils/paginate');
const { istHour, istDateString, addDays, isValidDateString } = require('../utils/time');
const { ensureSchedulesForRoute } = require('./scheduleService');

const BANDS = {
  early: [0, 6],
  morning: [6, 12],
  afternoon: [12, 18],
  night: [18, 24],
};
const inBands = (hour, bands) => !bands.length || bands.some((b) => BANDS[b] && hour >= BANDS[b][0] && hour < BANDS[b][1]);

const nameRegex = (n) => new RegExp(`^${escapeRegex(String(n).trim())}$`, 'i');

async function findRoute(from, to) {
  return Route.findOne({ fromName: nameRegex(from), toName: nameRegex(to), active: true });
}

/** Available-seat counts (+ cheapest available fare) per schedule. */
async function seatStats(scheduleIds) {
  const now = new Date();
  const rows = await Seat.aggregate([
    {
      $match: {
        schedule: { $in: scheduleIds },
        $or: [{ status: 'available' }, { status: 'locked', lockExpiresAt: { $lte: now } }],
      },
    },
    { $group: { _id: '$schedule', available: { $sum: 1 }, minPrice: { $min: '$price' } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
}

/**
 * @param {object} q { from, to, date, ac, type, minPrice, maxPrice, depart, arrive, minRating, sort }
 */
async function searchBuses(q) {
  const { from, to, date } = q;
  if (!isValidDateString(date)) throw new ApiError(400, 'Please choose a valid journey date.');
  const today = istDateString();
  if (date < today) throw new ApiError(400, 'Journey date cannot be in the past.');
  if (date > addDays(today, 90)) throw new ApiError(400, 'Bookings open up to 90 days in advance.');
  if (nameRegex(from).source === nameRegex(to).source) {
    throw new ApiError(400, 'Source and destination cannot be the same.');
  }

  const route = await findRoute(from, to);
  if (!route) return { route: null, date, count: 0, buses: [], message: `No buses run from ${from} to ${to} yet.` };

  await ensureSchedulesForRoute(route._id, date);

  const schedules = await Schedule.find({
    route: route._id,
    date,
    status: 'scheduled',
    departureAt: { $gt: new Date() },
  })
    .populate('bus')
    .lean();

  const stats = await seatStats(schedules.map((s) => s._id));

  let results = schedules
    .filter((s) => s.bus && s.bus.active)
    .map((s) => {
      const st = stats.get(String(s._id)) || { available: 0, minPrice: s.bus.basePrice };
      const bus = s.bus;
      const dep = bus.boardingPoints.map((p) => ({
        _id: p._id,
        name: p.name,
        landmark: p.landmark,
        time: new Date(new Date(s.departureAt).getTime() + p.offsetMin * 60000),
      }));
      const drop = bus.droppingPoints.map((p) => ({
        _id: p._id,
        name: p.name,
        landmark: p.landmark,
        time: new Date(new Date(s.arrivalAt).getTime() + p.offsetMin * 60000),
      }));
      return {
        scheduleId: s._id,
        busId: bus._id,
        busName: bus.name,
        busNumber: bus.busNumber,
        operator: bus.operator.name,
        busType: bus.busType,
        isAC: bus.isAC,
        layout: bus.layout,
        amenities: bus.amenities,
        rating: bus.rating,
        ratingCount: bus.ratingCount,
        departureAt: s.departureAt,
        arrivalAt: s.arrivalAt,
        durationMin: bus.durationMin,
        price: st.minPrice,
        availableSeats: st.available,
        boardingPoints: dep,
        droppingPoints: drop,
        // 0 = arrives the same day, 1 = next day, 2 = day after ...
        dayOffset: Math.round(
          (Date.parse(`${istDateString(s.arrivalAt)}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86400000
        ),
      };
    });

  // ---- filters
  if (q.ac === 'true') results = results.filter((b) => b.isAC);
  if (q.ac === 'false') results = results.filter((b) => !b.isAC);
  if (q.types && q.types.length) results = results.filter((b) => q.types.includes(b.busType));
  if (q.minPrice != null) results = results.filter((b) => b.price >= q.minPrice);
  if (q.maxPrice != null) results = results.filter((b) => b.price <= q.maxPrice);
  if (q.depart && q.depart.length) results = results.filter((b) => inBands(istHour(b.departureAt), q.depart));
  if (q.arrive && q.arrive.length) results = results.filter((b) => inBands(istHour(b.arrivalAt), q.arrive));
  if (q.minRating) results = results.filter((b) => b.rating >= q.minRating);

  // ---- sorting
  const sorters = {
    price: (a, b) => a.price - b.price,
    departure: (a, b) => new Date(a.departureAt) - new Date(b.departureAt),
    duration: (a, b) => a.durationMin - b.durationMin,
    rating: (a, b) => b.rating - a.rating || b.ratingCount - a.ratingCount,
  };
  results.sort(sorters[q.sort] || sorters.departure);

  return {
    route: { _id: route._id, from: route.fromName, to: route.toName, distanceKm: route.distanceKm },
    date,
    count: results.length,
    buses: results,
  };
}

module.exports = { searchBuses, findRoute, BANDS };
