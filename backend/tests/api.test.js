/**
 * End-to-end API tests (Supertest + an in-memory MongoDB).
 * They download a MongoDB binary on first run (mongodb-memory-server). Set MONGO_URI_TEST to use an
 * existing database instead, or SKIP_DB_TESTS=true to skip this file.
 */
process.env.NODE_ENV = 'test';
process.env.DEMO_OCCUPANCY = 'false'; // tests need every seat free
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret';
process.env.RAZORPAY_KEY_ID = 'rzp_test_dummy';
process.env.RAZORPAY_KEY_SECRET = 'rzp_secret_dummy';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_dummy';

const crypto = require('crypto');
const request = require('supertest');
const mongoose = require('mongoose');

const skip = process.env.SKIP_DB_TESTS === 'true';
const d = skip ? describe.skip : describe;

let mongod;
let app;
const models = {};
let tripId;
let scheduleId;

const sign = (o, p) => crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(`${o}|${p}`).digest('hex');

// minimal fake of the parts of the Razorpay SDK we use
const fakeRazorpay = {
  orders: { create: async ({ amount, receipt }) => ({ id: `order_${receipt}`, amount, currency: 'INR' }), fetchPayments: async () => ({ items: [] }) },
  payments: {
    fetch: async (id) => ({ id, status: 'captured', method: 'upi', order_id: fakeRazorpay._lastOrder, amount: fakeRazorpay._lastAmount }),
    refund: async (id, body) => ({ id: `rfnd_${id}`, status: 'processed', amount: body.amount }),
  },
};

async function registerUser(email) {
  const res = await request(app).post('/api/auth/register').send({ name: 'Test Traveller', email, mobile: '9876543210', password: 'Passw0rdX' });
  expect(res.status).toBe(201);
  return { token: res.body.token, id: res.body.user._id };
}
const auth = (t) => ({ Authorization: `Bearer ${t}` });

d('Yatrika API', () => {
  beforeAll(async () => {
    let uri = process.env.MONGO_URI_TEST;
    if (!uri) {
      const { MongoMemoryServer } = require('mongodb-memory-server');
      mongod = await MongoMemoryServer.create();
      uri = mongod.getUri('yatrika_test');
    }
    process.env.MONGO_URI = uri;
    await mongoose.connect(uri);
    app = require('../app');
    ['City', 'Route', 'Bus', 'Schedule', 'Seat', 'Booking', 'Payment', 'User', 'Coupon'].forEach((m) => {
      models[m] = require(`../models/${m}`);
    });
    await Promise.all(Object.values(models).map((m) => m.syncIndexes()));
    require('../services/paymentService').setRazorpayClient(fakeRazorpay);

    // catalogue: Indore -> Bhopal with one AC sleeper
    const [a, b] = await models.City.create([
      { name: 'Indore', state: 'Madhya Pradesh', lat: 22.7, lng: 75.8 },
      { name: 'Bhopal', state: 'Madhya Pradesh', lat: 23.2, lng: 77.4 },
    ]);
    const route = await models.Route.create({ from: a._id, to: b._id, fromName: 'Indore', toName: 'Bhopal', distanceKm: 190, typicalDurationMin: 240 });
    await models.Bus.create({
      name: 'Test Express', busNumber: 'MP09TT1001', operator: { name: 'Test Travels' }, route: route._id, busType: 'Sleeper', isAC: true,
      layout: 'sleeper', departureTime: '23:00', durationMin: 300, basePrice: 500,
      boardingPoints: [{ name: 'Indore Central', offsetMin: -15 }], droppingPoints: [{ name: 'Bhopal ISBT', offsetMin: 0 }],
    });
    await models.Coupon.create({ code: 'TEST100', title: 'Test', type: 'flat', value: 100, validTo: new Date(Date.now() + 86400000 * 30), minAmount: 100 });
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  test('health check', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.db).toBe('connected');
  });

  test('auth: register, duplicate, login, wrong password, protected route', async () => {
    const { token } = await registerUser('auth@test.com');
    expect((await request(app).post('/api/auth/register').send({ name: 'X Y', email: 'auth@test.com', mobile: '9876543210', password: 'Passw0rdX' })).status).toBe(409);
    expect((await request(app).post('/api/auth/login').send({ email: 'auth@test.com', password: 'wrong' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: 'auth@test.com', password: 'Passw0rdX' })).status).toBe(200);
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set(auth(token))).body.user.email).toBe('auth@test.com');
    expect((await request(app).get('/api/admin/dashboard').set(auth(token))).status).toBe(403);
  });

  test('search generates schedules and returns the bus with seat availability', async () => {
    const { istDateString, addDays } = require('../utils/time');
    const date = addDays(istDateString(), 1);
    const res = await request(app).get('/api/buses/search').query({ from: 'indore', to: 'BHOPAL', date });
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(1);
    expect(res.body.buses[0].availableSeats).toBe(36);
    scheduleId = res.body.buses[0].scheduleId;
    tripId = res.body.buses[0].boardingPoints[0]._id;
    expect((await request(app).get('/api/buses/search').query({ from: 'Indore', to: 'Indore', date })).status).toBe(400);
    expect((await request(app).get('/api/buses/search').query({ from: 'Indore', to: 'Bhopal', date: '2001-01-01' })).status).toBe(400);
    const filtered = await request(app).get('/api/buses/search').query({ from: 'Indore', to: 'Bhopal', date, ac: 'false' });
    expect(filtered.body.count).toBe(0);
  });

  test('concurrency: two users racing for the same seats – exactly one wins, no partial locks', async () => {
    const u1 = await registerUser('race1@test.com');
    const u2 = await registerUser('race2@test.com');
    const [r1, r2] = await Promise.all([
      request(app).post('/api/seats/lock').set(auth(u1.token)).send({ scheduleId, seats: ['L1', 'L2'] }),
      request(app).post('/api/seats/lock').set(auth(u2.token)).send({ scheduleId, seats: ['L2', 'L1'] }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 409]);
    const locked = await models.Seat.find({ schedule: scheduleId, status: 'locked' });
    expect(locked.map((s) => s.seatNumber).sort()).toEqual(['L1', 'L2']);
    // loser must not be left holding anything
    const loser = r1.status === 409 ? u1 : u2;
    const mine = await request(app).get(`/api/seats/${scheduleId}/my-lock`).set(auth(loser.token));
    expect(mine.body.seats).toHaveLength(0);
    await request(app).delete(`/api/seats/${scheduleId}/lock`).set(auth((r1.status === 200 ? u1 : u2).token));
  });

  test('10 parallel lock attempts on one seat produce exactly one winner', async () => {
    const users = await Promise.all(Array.from({ length: 10 }, (_, i) => registerUser(`bulk${i}@test.com`)));
    const results = await Promise.all(users.map((u) => request(app).post('/api/seats/lock').set(auth(u.token)).send({ scheduleId, seats: ['U5'] })));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(9);
    const winnerIdx = results.findIndex((r) => r.status === 200);
    await request(app).delete(`/api/seats/${scheduleId}/lock`).set(auth(users[winnerIdx].token));
  });

  test('lock expiry frees the seat for someone else', async () => {
    const a = await registerUser('expire1@test.com');
    const b = await registerUser('expire2@test.com');
    expect((await request(app).post('/api/seats/lock').set(auth(a.token)).send({ scheduleId, seats: ['L10'] })).status).toBe(200);
    expect((await request(app).post('/api/seats/lock').set(auth(b.token)).send({ scheduleId, seats: ['L10'] })).status).toBe(409);
    await models.Seat.updateOne({ schedule: scheduleId, seatNumber: 'L10' }, { lockExpiresAt: new Date(Date.now() - 1000) });
    const map = await request(app).get(`/api/seats/${scheduleId}`);
    expect(map.body.seats.find((s) => s.seatNumber === 'L10').status).toBe('available');
    expect((await request(app).post('/api/seats/lock').set(auth(b.token)).send({ scheduleId, seats: ['L10'] })).status).toBe(200);
  });

  test('full flow: lock -> booking -> order -> verify -> confirmed -> ticket -> cancel + refund', async () => {
    const u = await registerUser('flow@test.com');
    const lock = await request(app).post('/api/seats/lock').set(auth(u.token)).send({ scheduleId, seats: ['L16', 'L17'] });
    expect(lock.status).toBe(200);

    const detail = await request(app).get(`/api/buses/schedule/${scheduleId}`).set(auth(u.token));
    const bp = detail.body.boardingPoints[0]._id;
    const dp = detail.body.droppingPoints[0]._id;
    const mineSeats = detail.body.seats.filter((s) => s.mine).map((s) => s.seatNumber).sort();
    expect(mineSeats).toEqual(['L16', 'L17']);

    // invalid: passenger for a seat that is not locked
    const bad = await request(app).post('/api/bookings').set(auth(u.token)).send({
      scheduleId, boardingPointId: bp, droppingPointId: dp,
      contact: { mobile: '9876543210', email: 'flow@test.com' },
      passengers: [{ name: 'Only One', age: 30, gender: 'male', seatNumber: 'L16' }],
    });
    expect(bad.status).toBe(400);

    const created = await request(app).post('/api/bookings').set(auth(u.token)).send({
      scheduleId, boardingPointId: bp, droppingPointId: dp, couponCode: 'TEST100',
      contact: { mobile: '9876543210', email: 'flow@test.com' },
      passengers: [
        { name: 'Asha Rao', age: 30, gender: 'female', seatNumber: 'L16' },
        { name: 'Ravi Rao', age: 33, gender: 'male', seatNumber: 'L17' },
      ],
    });
    expect(created.status).toBe(201);
    const booking = created.body.booking;
    expect(booking.status).toBe('pending_payment');
    expect(booking.fare.discount).toBe(100);
    expect(booking.fare.total).toBeCloseTo(booking.fare.baseFare - 100 + booking.fare.taxes + booking.fare.convenienceFee, 2);

    const order = await request(app).post('/api/payments/create-order').set(auth(u.token)).send({ bookingId: booking._id });
    expect(order.status).toBe(200);
    expect(order.body.order.amount).toBe(Math.round(booking.fare.total * 100));
    // second call re-uses the same order (duplicate-payment prevention)
    const again = await request(app).post('/api/payments/create-order').set(auth(u.token)).send({ bookingId: booking._id });
    expect(again.body.order.orderId).toBe(order.body.order.orderId);
    expect(await models.Payment.countDocuments({ booking: booking._id })).toBe(1);

    fakeRazorpay._lastOrder = order.body.order.orderId;
    fakeRazorpay._lastAmount = order.body.order.amount;

    // forged signature is rejected and the booking stays unpaid
    const forged = await request(app).post('/api/payments/verify').set(auth(u.token)).send({
      razorpay_order_id: order.body.order.orderId, razorpay_payment_id: 'pay_forged123', razorpay_signature: 'f'.repeat(64),
    });
    expect(forged.status).toBe(400);
    expect((await models.Booking.findById(booking._id)).status).toBe('pending_payment');

    const payId = 'pay_real123456';
    const sig = sign(order.body.order.orderId, payId);
    const verified = await request(app).post('/api/payments/verify').set(auth(u.token)).send({
      razorpay_order_id: order.body.order.orderId, razorpay_payment_id: payId, razorpay_signature: sig,
    });
    expect(verified.status).toBe(200);
    expect(verified.body.status).toBe('success');

    // idempotent: verifying again does not break anything
    const twice = await request(app).post('/api/payments/verify').set(auth(u.token)).send({
      razorpay_order_id: order.body.order.orderId, razorpay_payment_id: payId, razorpay_signature: sig,
    });
    expect(twice.status).toBe(200);

    const seats = await models.Seat.find({ schedule: scheduleId, seatNumber: { $in: ['L16', 'L17'] } });
    expect(seats.every((s) => s.status === 'booked')).toBe(true);

    // booked seats cannot be locked by anyone else
    const other = await registerUser('other@test.com');
    expect((await request(app).post('/api/seats/lock').set(auth(other.token)).send({ scheduleId, seats: ['L16'] })).status).toBe(409);

    // webhook with a valid signature is accepted, a bad one rejected
    const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: payId, order_id: order.body.order.orderId, amount: order.body.order.amount, method: 'upi' } } } });
    const wsig = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(body).digest('hex');
    expect((await request(app).post('/api/payments/webhook').set('Content-Type', 'application/json').set('x-razorpay-signature', wsig).send(body)).status).toBe(200);
    expect((await request(app).post('/api/payments/webhook').set('Content-Type', 'application/json').set('x-razorpay-signature', 'bad').send(body)).status).toBe(400);

    // ticket PDF + my bookings
    const pdf = await request(app).get(`/api/bookings/${booking._id}/ticket.pdf`).set(auth(u.token)).buffer().parse((res, cb) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toMatch(/pdf/);
    expect(pdf.body.slice(0, 4).toString()).toBe('%PDF');
    expect((await request(app).get('/api/bookings/mine').set(auth(u.token))).body.bookings).toHaveLength(1);
    expect((await request(app).get(`/api/bookings/${booking._id}/ticket.pdf`).set(auth(other.token))).status).toBe(404);

    // cancel -> seats released + refund (>24h before departure => 90%)
    const cancel = await request(app).post(`/api/bookings/${booking._id}/cancel`).set(auth(u.token)).send({ reason: 'test' });
    expect(cancel.status).toBe(200);
    expect(cancel.body.booking.status).toBe('cancelled');
    expect(cancel.body.booking.cancellation.refundAmount).toBeGreaterThan(0);
    const freed = await models.Seat.find({ schedule: scheduleId, seatNumber: { $in: ['L16', 'L17'] } });
    expect(freed.every((s) => s.status === 'available')).toBe(true);
    const payment = await models.Payment.findOne({ booking: booking._id });
    expect(payment.refund.status).toBe('processed');
    expect((await request(app).post(`/api/bookings/${booking._id}/cancel`).set(auth(u.token)).send({})).status).toBe(409);
  });

  test('coupon validation', async () => {
    const u = await registerUser('coupon@test.com');
    const ok = await request(app).post('/api/coupons/validate').set(auth(u.token)).send({ code: 'test100', amount: 500 });
    expect(ok.body.discount).toBe(100);
    expect((await request(app).post('/api/coupons/validate').set(auth(u.token)).send({ code: 'NOPE', amount: 500 })).status).toBe(400);
  });

  test('input is sanitised against NoSQL operator injection', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } });
    expect(res.status).toBe(400);
  });
});
