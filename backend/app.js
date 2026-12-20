const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const env = require('./config/env');
const sanitize = require('./middleware/sanitize');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();

// Behind Render / Railway / Nginx the real client IP is in X-Forwarded-For
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false, // the React build loads Razorpay + Google Fonts; API itself serves JSON only
  })
);
app.use(
  cors((req, cb) => {
    const origin = req.header('Origin');
    const host = req.header('X-Forwarded-Host') || req.header('Host');
    let allowed = !origin; // curl, server-to-server and webhook calls have no Origin header
    if (origin) {
      const clean = origin.replace(/\/$/, '');
      let originHost = '';
      try {
        originHost = new URL(clean).host;
      } catch (e) {
        originHost = '';
      }
      if (env.clientUrls.includes(clean)) allowed = true; // CLIENT_URL
      else if (originHost && originHost === host) allowed = true; // the app served by this same server
      else if (!env.isProd) allowed = true; // development: localhost, LAN, tunnels
    }
    if (allowed) return cb(null, { origin: true, credentials: true });
    const err = new Error('Not allowed by CORS');
    err.status = 403;
    return cb(err);
  })
);
app.use(compression());
if (env.nodeEnv !== 'test') app.use(morgan(env.isProd ? 'combined' : 'dev'));

// Keep the raw bytes: the Razorpay webhook signature is computed over the exact body.
app.use(
  express.json({
    limit: '1mb',
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
app.use(sanitize);

const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 1000, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many requests. Please slow down.' } });
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.nodeEnv === 'test' ? 10000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Please try again in a few minutes.' },
});

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    status: 'ok',
    db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    razorpay: env.razorpayConfigured ? 'configured' : 'not configured',
    uptime: Math.round(process.uptime()),
  });
});

app.use('/api', apiLimiter);
app.use('/api/auth', authLimiter, require('./routes/authRoutes'));
app.use('/api/buses', require('./routes/busRoutes'));
app.use('/api/seats', require('./routes/seatRoutes'));
app.use('/api/bookings', require('./routes/bookingRoutes'));
app.use('/api/payments', require('./routes/paymentRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api', require('./routes/miscRoutes'));

// Optional: serve the built React app from the same server (single-service deployment).
const clientBuild = path.join(__dirname, '..', 'frontend', 'build');
if (env.serveClient && fs.existsSync(path.join(clientBuild, 'index.html'))) {
  app.use(express.static(clientBuild, { maxAge: '7d', index: false }));
  app.get(/^(?!\/api|\/socket\.io).*/, (req, res) => res.sendFile(path.join(clientBuild, 'index.html')));
}

app.use('/api', notFound);
app.use(errorHandler);

module.exports = app;