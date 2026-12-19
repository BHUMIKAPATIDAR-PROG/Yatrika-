/**
 * Yatrika demo-data seeder.
 *
 *   npm run seed          -> additive & idempotent: keeps existing data, only inserts what is missing
 *   npm run seed:reset    -> wipes every Yatrika collection first
 *   node seed/seed.js --no-bookings   -> skip demo bookings / payments (dashboard starts empty)
 */
const env = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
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
const Notification = require('../models/Notification');
const data = require('./data');
const { generateForBuses } = require('../services/scheduleService');
const { generateLayout, seatPrice } = require('../utils/seatLayout');
const { computeFare } = require('../utils/fare');
const { refundPercent, refundAmount } = require('../utils/refundPolicy');
const { generatePNR } = require('../utils/pnr');
const { istDateString, istDateTime, addDays } = require('../utils/time');

const args = new Set(process.argv.slice(2));
const log = (...a) => console.log('[seed]', ...a);

async function wipe() {
  log('Resetting database...');
  await Promise.all([User, City, Route, Bus, Schedule, Seat, Booking, Payment, Coupon, Review, Support, Notification].map((m) => m.deleteMany({})));
}

async function upsertUser({ name, email, mobile, password, role = 'user', gender = '' }) {
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({ name, email, mobile, password, role, gender });
    return { user, created: true };
  }
  return { user, created: false };
}

async function seedCatalogue() {
  const cities = data.buildCities();
  await City.bulkWrite(
    cities.map((c) => ({ updateOne: { filter: { name: c.name }, update: { $setOnInsert: c }, upsert: true } })),
    { ordered: false }
  );
  const cityDocs = await City.find().lean();
  const cityId = new Map(cityDocs.map((c) => [c.name, c._id]));

  const routes = data.buildRoutes();
  await Route.bulkWrite(
    routes.map((r) => ({
      updateOne: {
        filter: { from: cityId.get(r.fromName), to: cityId.get(r.toName) },
        update: { $setOnInsert: { ...r, from: cityId.get(r.fromName), to: cityId.get(r.toName) } },
        upsert: true,
      },
    })),
    { ordered: false }
  );
  const routeDocs = await Route.find().lean();
  const routeId = new Map(routeDocs.map((r) => [`${r.fromName}|${r.toName}`, r._id]));

  const buses = data.buildBuses(routes, cities);
  await Bus.bulkWrite(
    buses.map((b) => {
      const { routeKey, ...rest } = b;
      return { updateOne: { filter: { busNumber: b.busNumber }, update: { $setOnInsert: { ...rest, route: routeId.get(routeKey) } }, upsert: true } };
    }),
    { ordered: false }
  );
  return { cityCount: cityDocs.length, routeCount: routeDocs.length };
}

async function seedPeople() {
  const admin = await upsertUser({ name: 'Yatrika Admin', email: env.seed.adminEmail, mobile: '9000000001', password: env.seed.adminPassword, role: 'admin' });
  const demo = await upsertUser({ name: 'Bhumika Demo', email: env.seed.demoEmail, mobile: '9000000002', password: env.seed.demoPassword, gender: 'female' });
  const others = [];
  for (const p of data.buildPeople(16)) {
    // eslint-disable-next-line no-await-in-loop
    const { user } = await upsertUser({ ...p, password: `Seed@${Math.random().toString(36).slice(2, 10)}9` });
    others.push(user);
  }
  return { admin: admin.user, demo: demo.user, reviewers: others };
}

async function seedCoupons() {
  await Coupon.bulkWrite(
    data.COUPONS().map((c) => ({ updateOne: { filter: { code: c.code }, update: { $setOnInsert: c }, upsert: true } })),
    { ordered: false }
  );
}

async function seedReviews(reviewers) {
  const rng = data.mulberry32(4242);
  const fresh = await Bus.find({ ratingCount: 0 }).select('_id basePrice').lean();
  if (!fresh.length) return 0;
  const docs = [];
  const ratings = new Map();
  fresh.forEach((bus) => {
    const quality = rng();
    const n = data.between(rng, 2, 4);
    const who = data.shuffle(rng, reviewers).slice(0, n);
    who.forEach((u) => {
      const r = data.reviewFor(rng, quality);
      docs.push({
        user: u._id,
        bus: bus._id,
        rating: r.rating,
        title: r.title,
        comment: r.comment,
        visible: true,
        featured: r.rating === 5 && r.comment.length > 90 && rng() < 0.05,
      });
      const cur = ratings.get(String(bus._id)) || { sum: 0, n: 0 };
      ratings.set(String(bus._id), { sum: cur.sum + r.rating, n: cur.n + 1 });
    });
  });
  for (let i = 0; i < docs.length; i += 2000) {
    // eslint-disable-next-line no-await-in-loop
    await Review.insertMany(docs.slice(i, i + 2000), { ordered: false });
  }
  await Bus.bulkWrite(
    [...ratings.entries()].map(([id, v]) => ({ updateOne: { filter: { _id: id }, update: { rating: Math.round((v.sum / v.n) * 10) / 10, ratingCount: v.n } } })),
    { ordered: false }
  );
  // make sure the home page always has a handful of testimonials
  if ((await Review.countDocuments({ featured: true })) < 6) {
    const best = await Review.find({ rating: 5, visible: true }).limit(6).select('_id').lean();
    await Review.updateMany({ _id: { $in: best.map((b) => b._id) } }, { featured: true });
  }
  return docs.length;
}

/** Past (analytics) bookings + a few upcoming trips for the demo customer. */
async function seedBookings(people) {
  if (await Booking.exists({ seeded: true })) {
    log('Demo bookings already present – skipping.');
    return;
  }
  const rng = data.mulberry32(9001);
  const buses = await Bus.find({ active: true }).populate('route').lean();
  const customers = [people.demo, ...people.reviewers];
  const today = istDateString();
  const bookings = [];
  const payments = [];

  const makeBooking = ({ bus, dateStr, user, seatCount, status, confirmedAt }) => {
    const layout = generateLayout(bus.layout);
    const chosen = data.shuffle(rng, layout).slice(0, seatCount);
    const departureAt = istDateTime(dateStr, bus.departureTime);
    const arrivalAt = new Date(departureAt.getTime() + bus.durationMin * 60000);
    const seats = chosen.map((s) => ({
      seatNumber: s.seatNumber,
      deck: s.deck,
      position: s.position,
      price: seatPrice(bus.basePrice, s.factor, 1),
      passenger: {
        name: `${data.pickOne(rng, data.CITIES.length ? ['Aarav', 'Diya', 'Rohan', 'Meera', 'Kabir', 'Anaya', 'Vihaan', 'Ira'] : [])} ${data.pickOne(rng, ['Sharma', 'Patel', 'Verma', 'Nair', 'Gupta', 'Rao'])}`,
        age: data.between(rng, 18, 62),
        gender: rng() < 0.5 ? 'male' : 'female',
      },
    }));
    const base = seats.reduce((s, x) => s + x.price, 0);
    const fare = computeFare(base, 0);
    const bp = bus.boardingPoints[0];
    const dp = bus.droppingPoints[bus.droppingPoints.length - 1];
    const booking = {
      pnr: generatePNR(),
      user: user._id,
      schedule: null,
      bus: bus._id,
      route: bus.route._id,
      fromName: bus.route.fromName,
      toName: bus.route.toName,
      busName: bus.name,
      operatorName: bus.operator.name,
      busType: bus.busType,
      isAC: bus.isAC,
      journeyDate: dateStr,
      departureAt,
      arrivalAt,
      boarding: { name: bp.name, landmark: bp.landmark, time: new Date(departureAt.getTime() + bp.offsetMin * 60000) },
      dropping: { name: dp.name, landmark: dp.landmark, time: new Date(arrivalAt.getTime() + dp.offsetMin * 60000) },
      seats,
      contact: { mobile: user.mobile || '9000000002', email: user.email },
      fare,
      status,
      expiresAt: confirmedAt,
      confirmedAt,
      seeded: true,
    };
    if (status === 'cancelled') {
      const pct = refundPercent(departureAt, new Date(confirmedAt.getTime() + 3600000 * 30));
      booking.cancellation = { cancelledAt: new Date(confirmedAt.getTime() + 3600000 * 6), cancelledBy: 'user', reason: 'Change of plans', refundPercent: pct, refundAmount: refundAmount(fare, pct) };
    }
    return booking;
  };

  // ---- 1) historical bookings across the last 30 days (powers charts & reports)
  const total = 220;
  for (let i = 0; i < total; i += 1) {
    const bus = data.pickOne(rng, buses);
    const daysAgo = data.between(rng, 1, 29);
    const dateStr = addDays(today, -daysAgo);
    const confirmedAt = new Date(istDateTime(dateStr, bus.departureTime).getTime() - data.between(rng, 3, 60) * 3600000);
    if (confirmedAt < new Date(Date.now() - 30 * 86400000)) continue;
    const status = rng() < 0.09 ? 'cancelled' : 'confirmed';
    bookings.push(makeBooking({ bus, dateStr, user: data.pickOne(rng, customers), seatCount: data.between(rng, 1, 3), status, confirmedAt }));
  }

  // ---- 2) upcoming trips for the demo customer (so My Bookings / cancellation can be tried)
  const upcoming = [];
  for (let i = 0; i < 3; i += 1) {
    const bus = data.pickOne(rng, buses.filter((b) => b.route.popular));
    const dateStr = addDays(today, data.between(rng, 2, 5));
    const b = makeBooking({ bus, dateStr, user: people.demo, seatCount: data.between(rng, 1, 2), status: 'confirmed', confirmedAt: new Date() });
    upcoming.push(b);
    bookings.push(b);
  }

  // ---- schedules for every booking (past ones carry no seat documents)
  for (const b of bookings) {
    // eslint-disable-next-line no-await-in-loop
    const sch = await Schedule.findOneAndUpdate(
      { bus: b.bus, date: b.journeyDate },
      { $setOnInsert: { bus: b.bus, route: b.route, date: b.journeyDate, departureAt: b.departureAt, arrivalAt: b.arrivalAt, priceMultiplier: 1, status: 'scheduled' } },
      { upsert: true, new: true }
    );
    b.schedule = sch._id;
  }

  const created = await Booking.insertMany(bookings, { ordered: false });
  created.forEach((b) => {
    const cancelled = b.status === 'cancelled';
    const refundAmt = cancelled ? b.cancellation.refundAmount : 0;
    payments.push({
      booking: b._id,
      user: b.user,
      razorpayOrderId: `order_seed_${b.pnr}`,
      razorpayPaymentId: `pay_seed_${b.pnr}`,
      amount: b.fare.total,
      amountPaise: Math.round(b.fare.total * 100),
      status: cancelled ? (refundAmt >= b.fare.total ? 'refunded' : 'partially_refunded') : 'captured',
      method: data.pickOne(rng, ['upi', 'upi', 'card', 'netbanking']),
      signatureVerified: true,
      capturedAt: b.confirmedAt,
      refund: cancelled
        ? { status: 'processed', amount: refundAmt, percent: b.cancellation.refundPercent, requestedAt: b.cancellation.cancelledAt, processedAt: b.cancellation.cancelledAt, note: 'Seeded demo refund' }
        : { status: 'none' },
      events: [{ type: 'seeded', info: 'demo data' }],
      seeded: true,
    });
  });
  const paymentDocs = await Payment.insertMany(payments, { ordered: false });
  const payByBooking = new Map(paymentDocs.map((p) => [String(p.booking), p._id]));
  await Booking.bulkWrite(created.map((b) => ({ updateOne: { filter: { _id: b._id }, update: { payment: payByBooking.get(String(b._id)) } } })));

  // ---- mark seats of upcoming demo trips as booked
  for (const b of upcoming) {
    const doc = created.find((c) => c.pnr === b.pnr);
    // eslint-disable-next-line no-await-in-loop
    await generateForBuses([buses.find((x) => String(x._id) === String(b.bus))], [b.journeyDate]);
    // eslint-disable-next-line no-await-in-loop
    await Seat.updateMany(
      { schedule: b.schedule, seatNumber: { $in: b.seats.map((s) => s.seatNumber) } },
      { $set: { status: 'booked', booking: doc._id } }
    );
  }
  log(`Created ${created.length} demo bookings (${upcoming.length} upcoming for ${people.demo.email}).`);

  await Support.create({
    user: people.demo._id,
    name: people.demo.name,
    email: people.demo.email,
    category: 'refund',
    subject: 'Refund status for a cancelled trip',
    message: 'I cancelled a trip last week and would like to know when the refund will reach my account.',
    status: 'in_progress',
    replies: [{ by: 'admin', name: 'Yatrika Support', message: 'Hi! Refunds are credited to the original payment method within 5–7 working days after cancellation.' }],
  });
}

async function main() {
  const t0 = Date.now();
  await connectDB();
  if (args.has('--reset')) await wipe();

  log('Cities, routes, buses...');
  await seedCatalogue();
  const people = await seedPeople();
  await seedCoupons();
  const reviews = await seedReviews(people.reviewers);
  if (reviews) log(`Created ${reviews} reviews.`);

  log('Generating schedules & seat maps for the next 3 days (this can take a minute)...');
  const buses = await Bus.find({ active: true }).lean();
  const dates = Array.from({ length: 3 }, (_, i) => addDays(istDateString(), i));
  let created = 0;
  for (let i = 0; i < buses.length; i += 100) {
    // eslint-disable-next-line no-await-in-loop
    created += await generateForBuses(buses.slice(i, i + 100), dates);
  }
  log(`Created ${created} new schedules.`);

  if (!args.has('--no-bookings')) await seedBookings(people);

  const [c, r, b, s, u] = await Promise.all([City.countDocuments(), Route.countDocuments(), Bus.countDocuments(), Schedule.countDocuments(), User.countDocuments()]);
  console.log('\n==================== YATRIKA SEED COMPLETE ====================');
  console.log(` Cities: ${c}   Routes: ${r}   Buses: ${b}   Schedules: ${s}   Users: ${u}   (${Math.round((Date.now() - t0) / 1000)}s)`);
  console.log('\n Admin login   :', env.seed.adminEmail, '/', env.seed.adminPassword);
  console.log(' Customer login:', env.seed.demoEmail, '/', env.seed.demoPassword);
  console.log(' Try searching : Indore -> Bhopal / Pune / Mumbai (any date from today)');
  console.log('===============================================================\n');
  await disconnectDB();
}

main().catch(async (err) => {
  console.error('[seed] failed:', err);
  await disconnectDB().catch(() => {});
  process.exit(1);
});
