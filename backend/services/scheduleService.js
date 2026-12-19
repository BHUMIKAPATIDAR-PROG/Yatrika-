const Bus = require('../models/Bus');
const Schedule = require('../models/Schedule');
const Seat = require('../models/Seat');
const { generateLayout, seatPrice } = require('../utils/seatLayout');
const { istDateString, istDateTime, addDays, weekday } = require('../utils/time');
const env = require('../config/env');

const CHUNK = 4000;

/** Fri / Sat / Sun departures cost 10% more. */
const multiplierFor = (dateStr) => ([5, 6, 0].includes(weekday(dateStr)) ? 1.1 : 1);

/** Small deterministic hash so the same trip always gets the same demo occupancy. */
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Demo occupancy: most trips start 5-50% full, roughly 1 in 12 trips is fully booked.
 * Only used when DEMO_OCCUPANCY is on (never in production).
 */
function occupancyFor(scheduleId) {
  if (!env.demoOccupancy) return { soldOut: false, pct: 0, salt: 0 };
  const h = hash(String(scheduleId));
  return { soldOut: h % 12 === 0, pct: 5 + ((h >>> 4) % 46), salt: (h >>> 12) % 97 };
}

function buildSeatDocs(scheduleId, bus, multiplier) {
  const occ = occupancyFor(scheduleId);
  return generateLayout(bus.layout).map((s) => ({
    schedule: scheduleId,
    seatNumber: s.seatNumber,
    deck: s.deck,
    row: s.row,
    col: s.col,
    position: s.position,
    price: seatPrice(bus.basePrice, s.factor, multiplier),
    status: occ.soldOut || (s.row * 7 + s.col * 13 + occ.salt) % 100 < occ.pct ? 'booked' : 'available',
  }));
}

async function insertIgnoringDuplicates(Model, docs) {
  for (let i = 0; i < docs.length; i += CHUNK) {
    try {
      // eslint-disable-next-line no-await-in-loop
      await Model.insertMany(docs.slice(i, i + CHUNK), { ordered: false, lean: true });
    } catch (err) {
      // duplicate-key errors mean another request created the same document first: that's fine.
      const dupOnly =
        err.code === 11000 ||
        (Array.isArray(err.writeErrors) && err.writeErrors.every((w) => (w.err ? w.err.code : w.code) === 11000));
      if (!dupOnly) throw err;
    }
  }
}

/**
 * A schedule without any Seat documents would show as "Sold out" forever. This can happen if an earlier
 * run was interrupted, so every time schedules are looked at, trips that have no seats get them created.
 */
async function repairMissingSeats(scheduleIds, buses) {
  if (!scheduleIds.length) return 0;
  const withSeats = new Set((await Seat.distinct('schedule', { schedule: { $in: scheduleIds } })).map(String));
  const missing = scheduleIds.filter((id) => !withSeats.has(String(id)));
  if (!missing.length) return 0;
  const schedules = await Schedule.find({ _id: { $in: missing }, departureAt: { $gt: new Date() } })
    .select('bus priceMultiplier')
    .lean();
  const busById = new Map(buses.map((b) => [String(b._id), b]));
  const docs = [];
  schedules.forEach((sch) => {
    const bus = busById.get(String(sch.bus));
    if (bus) docs.push(...buildSeatDocs(sch._id, bus, sch.priceMultiplier));
  });
  await insertIgnoringDuplicates(Seat, docs);
  return schedules.length;
}

/**
 * Makes sure a Schedule (+ its Seat documents) exists for every (bus, date) pair.
 * Idempotent and safe under concurrent calls (unique indexes).
 * @param {Array} buses  lean Bus docs
 * @param {string[]} dates 'YYYY-MM-DD'
 * @returns {Promise<number>} number of schedules created
 */
async function generateForBuses(buses, dates) {
  if (!buses.length || !dates.length) return 0;
  const busIds = buses.map((b) => b._id);
  const existing = await Schedule.find({ bus: { $in: busIds }, date: { $in: dates } })
    .select('bus date')
    .lean();
  const have = new Set(existing.map((s) => `${s.bus}|${s.date}`));
  await repairMissingSeats(existing.map((s) => s._id), buses);

  const toCreate = [];
  buses.forEach((bus) => {
    dates.forEach((date) => {
      if (have.has(`${bus._id}|${date}`)) return;
      const departureAt = istDateTime(date, bus.departureTime);
      toCreate.push({
        bus: bus._id,
        route: bus.route,
        date,
        departureAt,
        arrivalAt: new Date(departureAt.getTime() + bus.durationMin * 60000),
        priceMultiplier: multiplierFor(date),
        status: 'scheduled',
      });
    });
  });
  if (!toCreate.length) return 0;

  await insertIgnoringDuplicates(Schedule, toCreate);

  // Re-read what exists now (covers rows created by a concurrent request) and make sure seats exist.
  const created = await Schedule.find({
    bus: { $in: toCreate.map((s) => s.bus) },
    date: { $in: [...new Set(toCreate.map((s) => s.date))] },
  })
    .select('bus date priceMultiplier')
    .lean();
  const wanted = new Set(toCreate.map((s) => `${s.bus}|${s.date}`));
  const busById = new Map(buses.map((b) => [String(b._id), b]));
  const seatDocs = [];
  created.forEach((sch) => {
    if (!wanted.has(`${sch.bus}|${sch.date}`)) return;
    seatDocs.push(...buildSeatDocs(sch._id, busById.get(String(sch.bus)), sch.priceMultiplier));
  });
  await insertIgnoringDuplicates(Seat, seatDocs);
  return toCreate.length;
}

/** Lazily creates schedules for all active buses on a route for one date (used by search). */
async function ensureSchedulesForRoute(routeId, dateStr) {
  const buses = await Bus.find({ route: routeId, active: true }).lean();
  return generateForBuses(buses, [dateStr]);
}

/** Keeps the next `days` days of schedules available for every active bus. */
async function ensureUpcoming(days = 3) {
  const today = istDateString();
  const dates = Array.from({ length: days }, (_, i) => addDays(today, i));
  const buses = await Bus.find({ active: true }).lean();
  let created = 0;
  for (let i = 0; i < buses.length; i += 100) {
    // eslint-disable-next-line no-await-in-loop
    created += await generateForBuses(buses.slice(i, i + 100), dates);
  }
  return created;
}

module.exports = { repairMissingSeats, generateForBuses, ensureSchedulesForRoute, ensureUpcoming, buildSeatDocs, multiplierFor };
