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
  cors({
    origin: (origin, cb) => {
      // same-origin requests, curl and server-to-server (webhook) calls have no Origin header
      if (!origin || env.clientUrls.includes(origin.replace(/\/$/, ''))) return cb(null, true);
      // Local development: allow the app on any localhost / 127.0.0.1 port (3000, 3001, ...)
      if (!env.isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return cb(null, true);
      // Development only: any other origin (LAN IP, tunnels, port forwarding) is allowed too, with a console hint.
      if (!env.isProd) {
        console.warn(`[cors] allowing dev origin ${origin}. Set CLIENT_URL=${origin} in backend/.env for production-like behaviour.`);
        return cb(null, true);
      }
      return cb(new Error('Not allowed by CORS'));
    },
    credentials: true,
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
