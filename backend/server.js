const http = require('http');
const env = require('./config/env');
const { connectDB } = require('./config/db');
const app = require('./app');
const { initSocket } = require('./services/socket');
const { cleanupExpired } = require('./services/seatService');
const { ensureUpcoming } = require('./services/scheduleService');

async function start() {
  await connectDB();

  const server = http.createServer(app);
  initSocket(server);

  server.listen(env.port, () => {
    console.log(`[server] Yatrika API running on port ${env.port} (${env.nodeEnv})`);
    if (!env.razorpayConfigured) console.warn('[server] Razorpay keys missing – payments are disabled until RAZORPAY_KEY_ID/SECRET are set.');
  });

  // Expire seat locks / unpaid bookings every 30 seconds.
  const lockTimer = setInterval(() => cleanupExpired().catch((e) => console.error('[cleanup]', e.message)), 30 * 1000);
  // Keep the next 3 days of schedules (further dates are generated on demand when searched) generated.
  const scheduleJob = () => ensureUpcoming(3).then((n) => n && console.log(`[schedules] created ${n} new schedules`)).catch((e) => console.error('[schedules]', e.message));
  scheduleJob();
  const scheduleTimer = setInterval(scheduleJob, 6 * 60 * 60 * 1000);

  const shutdown = (signal) => {
    console.log(`[server] ${signal} received, shutting down...`);
    clearInterval(lockTimer);
    clearInterval(scheduleTimer);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err) => {
  console.error('[server] failed to start:', err.message);
  process.exit(1);
});

process.on('unhandledRejection', (err) => console.error('[unhandledRejection]', err));
