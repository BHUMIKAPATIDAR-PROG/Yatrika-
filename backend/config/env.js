require('dotenv').config();

// Some home/office networks and ISPs block the DNS SRV lookups that mongodb+srv:// links need
// ("querySrv ECONNREFUSED"). Setting DNS_SERVERS=8.8.8.8,1.1.1.1 in .env makes Node use public DNS instead.
if (process.env.DNS_SERVERS) {
  // eslint-disable-next-line global-require
  require('dns').setServers(process.env.DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean));
}

const num = (v, d) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== undefined && v !== '' ? n : d;
};

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: num(process.env.PORT, 5000),
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/yatrika',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-insecure-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientUrls: (process.env.CLIENT_URL || 'http://localhost:3000')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean),
  serveClient: process.env.SERVE_CLIENT === 'true',

  seatLockMinutes: num(process.env.SEAT_LOCK_MINUTES, 5),
  maxSeatsPerBooking: num(process.env.MAX_SEATS_PER_BOOKING, 6),

  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: num(process.env.SMTP_PORT, 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.EMAIL_FROM || 'Yatrika <no-reply@yatrika.in>',
  },
  seed: {
    adminEmail: process.env.ADMIN_EMAIL || 'admin@yatrika.in',
    adminPassword: process.env.ADMIN_PASSWORD || 'Admin@12345',
    demoEmail: process.env.DEMO_EMAIL || 'demo@yatrika.in',
    demoPassword: process.env.DEMO_PASSWORD || 'Demo@12345',
  },
};

env.primaryClientUrl = env.clientUrls[0];
// Demo helpers: never active in production.
//  DEMO_PAYMENTS  - when Razorpay keys are NOT set, lets the checkout complete with a clearly labelled demo payment.
//  DEMO_OCCUPANCY - new trips start with some seats already taken (a few buses sold out), like a real marketplace.
// DEMO_SITE=true keeps them on for a public demo deployment (the checkout then clearly says "Demo payment").
const demoSite = process.env.DEMO_SITE === 'true';
env.demoPayments = (!env.isProd || demoSite) && process.env.DEMO_PAYMENTS !== 'false';
env.demoOccupancy = (!env.isProd || demoSite) && process.env.DEMO_OCCUPANCY !== 'false';
env.syncIndexes = process.env.SYNC_INDEXES !== 'false' && env.nodeEnv !== 'test';
env.razorpayConfigured = Boolean(env.razorpay.keyId && env.razorpay.keySecret);
env.cloudinaryConfigured = Boolean(
  env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret
);

if (env.isProd && env.jwtSecret === 'dev-only-insecure-secret-change-me') {
  throw new Error('JWT_SECRET must be set in production.');
}

module.exports = env;