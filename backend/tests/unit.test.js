process.env.NODE_ENV = 'test';
const crypto = require('crypto');
const { computeFare } = require('../utils/fare');
const { refundPercent, refundAmount } = require('../utils/refundPolicy');
const { verifyPaymentSignature, verifyWebhookSignature, ticketSignature } = require('../utils/signature');
const { generateLayout, seatPrice } = require('../utils/seatLayout');
const { istDateString, istDateTime, addDays, weekday } = require('../utils/time');
const { generatePNR } = require('../utils/pnr');
const { schemas } = require('../utils/schemas');
const data = require('../seed/data');

describe('fare', () => {
  test('breakdown adds up', () => {
    const f = computeFare(1000, 100);
    expect(f).toEqual({ baseFare: 1000, discount: 100, taxes: 45, convenienceFee: 20, total: 965 });
  });
  test('discount never exceeds base fare', () => {
    expect(computeFare(100, 500).discount).toBe(100);
  });
  test('convenience fee is clamped between 15 and 60', () => {
    expect(computeFare(200).convenienceFee).toBe(15);
    expect(computeFare(5000).convenienceFee).toBe(60);
  });
});

describe('refund policy', () => {
  const now = new Date('2026-01-10T10:00:00Z');
  const at = (h) => new Date(now.getTime() + h * 3600000);
  test.each([
    [48, 90],
    [24, 90],
    [13, 75],
    [7, 50],
    [3, 25],
    [1, 0],
    [-1, 0],
  ])('%i hours before departure -> %i%%', (hours, pct) => {
    expect(refundPercent(at(hours), now)).toBe(pct);
  });
  test('convenience fee is not refunded', () => {
    const fare = computeFare(1000, 0); // total 1070 (1000 + 50 + 20)
    expect(refundAmount(fare, 100)).toBe(fare.total - fare.convenienceFee);
    expect(refundAmount(fare, 50)).toBe(525);
  });
});

describe('signatures', () => {
  test('razorpay checkout signature', () => {
    const secret = 'test_secret';
    const sig = crypto.createHmac('sha256', secret).update('order_1|pay_1').digest('hex');
    expect(verifyPaymentSignature('order_1', 'pay_1', sig, secret)).toBe(true);
    expect(verifyPaymentSignature('order_1', 'pay_2', sig, secret)).toBe(false);
    expect(verifyPaymentSignature('order_1', 'pay_1', 'bad', secret)).toBe(false);
    expect(verifyPaymentSignature('order_1', 'pay_1', sig, '')).toBe(false);
  });
  test('webhook signature', () => {
    const body = Buffer.from('{"event":"payment.captured"}');
    const sig = crypto.createHmac('sha256', 'whsec').update(body).digest('hex');
    expect(verifyWebhookSignature(body, sig, 'whsec')).toBe(true);
    expect(verifyWebhookSignature(Buffer.from('{"event":"x"}'), sig, 'whsec')).toBe(false);
  });
  test('ticket signature is stable and secret-dependent', () => {
    expect(ticketSignature('YTRABC', 'a')).toBe(ticketSignature('YTRABC', 'a'));
    expect(ticketSignature('YTRABC', 'a')).not.toBe(ticketSignature('YTRABC', 'b'));
  });
});

describe('seat layouts', () => {
  test('seater has 40 unique seats, sleeper 36', () => {
    const a = generateLayout('seater');
    const b = generateLayout('sleeper');
    expect(a).toHaveLength(40);
    expect(b).toHaveLength(36);
    expect(new Set(a.map((s) => s.seatNumber)).size).toBe(40);
    expect(new Set(b.map((s) => s.seatNumber)).size).toBe(36);
    expect(b.filter((s) => s.deck === 'upper')).toHaveLength(18);
  });
  test('seat price rounds to 10', () => {
    expect(seatPrice(555, 1.04, 1.1) % 10).toBe(0);
  });
});

describe('time helpers (IST)', () => {
  test('istDateTime parses with +05:30', () => {
    expect(istDateTime('2026-03-01', '21:30').toISOString()).toBe('2026-03-01T16:00:00.000Z');
  });
  test('istDateString rolls over at IST midnight', () => {
    expect(istDateString(new Date('2026-03-01T18:30:00Z'))).toBe('2026-03-02');
    expect(istDateString(new Date('2026-03-01T18:29:00Z'))).toBe('2026-03-01');
  });
  test('addDays / weekday', () => {
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01');
    expect(weekday('2026-03-01')).toBe(0);
  });
});

describe('pnr', () => {
  test('format and uniqueness', () => {
    const set = new Set(Array.from({ length: 500 }, generatePNR));
    expect(set.size).toBe(500);
    set.forEach((p) => expect(p).toMatch(/^YTR[A-HJ-NP-Z2-9]{8}$/));
  });
});

describe('validation schemas', () => {
  test('register rejects weak password & bad mobile', () => {
    const base = { name: 'Test User', email: 'T@Example.com', mobile: '9876543210', password: 'abcd1234' };
    expect(schemas.register.safeParse(base).success).toBe(true);
    expect(schemas.register.parse(base).email).toBe('t@example.com');
    expect(schemas.register.safeParse({ ...base, password: 'short1' }).success).toBe(false);
    expect(schemas.register.safeParse({ ...base, password: 'onlyletters' }).success).toBe(false);
    expect(schemas.register.safeParse({ ...base, mobile: '1234567890' }).success).toBe(false);
  });
});

describe('seed dataset', () => {
  const cities = data.buildCities();
  const routes = data.buildRoutes();
  const buses = data.buildBuses(routes, cities);
  test('meets the required volume', () => {
    expect(cities.length).toBeGreaterThanOrEqual(40);
    expect(routes.length).toBeGreaterThanOrEqual(100);
    expect(buses.length).toBeGreaterThanOrEqual(300);
    expect(data.OPERATORS.length).toBeGreaterThanOrEqual(20);
  });
  test('every route has 3+ buses and bus numbers are unique', () => {
    const per = new Map();
    buses.forEach((b) => per.set(b.routeKey, (per.get(b.routeKey) || 0) + 1));
    expect(routes.every((r) => per.get(`${r.fromName}|${r.toName}`) >= 3)).toBe(true);
    expect(new Set(buses.map((b) => b.busNumber)).size).toBe(buses.length);
  });
  test('sample routes exist', () => {
    ['Bhopal', 'Ujjain', 'Pune', 'Mumbai', 'Ahmedabad'].forEach((to) =>
      expect(routes.some((r) => r.fromName === 'Indore' && r.toName === to)).toBe(true)
    );
  });
});
