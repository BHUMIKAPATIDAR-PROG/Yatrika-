# Yatrika – Online Bus Booking Platform

Yatrika is a full-stack MERN bus booking platform: search buses, pick seats on a live seat map, pay with Razorpay, get a PDF e-ticket with a QR code, cancel with automatic refunds, and manage everything from an admin console.

**Live demo:** https://yatrika-3okp.onrender.com (hosted on a free tier, so the first request can be slow)

## Screenshots

![Yatrika home page with bus search](docs/screenshots/yatrika-home.png)

<img src="docs/screenshots/yatrika-ticket.png" alt="Yatrika e-ticket" width="450">

## Tech stack

- **Frontend:** React 18 (Create React App), React Router 6, plain CSS, Recharts, Socket.IO client. JavaScript only.
- **Backend:** Node.js, Express 4, MongoDB + Mongoose 8, JWT auth, Zod validation, Socket.IO, Razorpay, Nodemailer, Cloudinary, PDFKit + QRCode.
- **Tests:** Jest + Supertest (+ mongodb-memory-server).

## Features

**Customers**
- Search by city, date, bus type, price, departure window, operator, amenities, rating; sort by price, time, duration, rating.
- Live seat map (seater 2+2, sleeper two-deck). Selected / available / held / booked states; updates in real time over Socket.IO.
- **5-minute seat lock** while you check out. Locked and booked seats both appear unavailable to other customers.
- Passenger details, saved passengers, coupons, fare breakdown (base, GST, convenience fee).
- Razorpay payment with **server-side signature verification**, webhook handling and reconciliation. The UI never shows success on its own.
- E-ticket (PDF + QR), public ticket verification page, booking history, cancellation with refund preview.
- Reviews and ratings, support tickets, notifications (in-app + email), forgot/reset password, profile and account deletion.

**Admin**
- Dashboard (revenue, bookings, top routes/operators), bookings, payments, refunds (retry / mark processed).
- CRUD for cities, routes, buses (photo upload), schedules, coupons.
- Reviews moderation, support inbox, customer management (block/unblock), reports with CSV export.

## Architecture

```mermaid
flowchart LR
  A[React client] -->|REST with JWT| B[Express routes]
  A <-->|Socket.IO seat updates| B
  B --> C[Middleware and controllers]
  C --> D[Services]
  D --> E[(MongoDB)]
  D --> F[Razorpay, SMTP, Cloudinary]
```

**Main relationships:** a Route connects two Cities, a Bus runs on a Route, a Schedule is one trip of a Bus, each Schedule has Seat documents, and a Booking links a User, a Schedule, passengers and a Payment.

## Project structure

```
yatrika/
├── backend/
│   ├── config/        env.js, db.js
│   ├── models/        User, City, Route, Bus, Schedule, Seat, Booking, Payment, Coupon, Review, Support, Notification
│   ├── controllers/   auth, bus, seat, booking, payment, misc, admin
│   ├── routes/        one router per controller + adminRoutes
│   ├── middleware/    auth, validate, sanitize, error, upload
│   ├── services/      seat locking, booking, payment, ticket PDF/QR, email, socket, cloudinary, search, schedules
│   ├── utils/         fare, refund policy, signature, time (IST), pnr, zod schemas ...
│   ├── seed/          data.js (generators), seed.js (idempotent seeder)
│   ├── tests/         unit.test.js, api.test.js
│   ├── app.js         Express app
│   └── server.js      HTTP + Socket.IO + background jobs
├── frontend/
│   ├── public/
│   └── src/
│       ├── components/  Navbar, SeatMap, SearchBox, UI kit, icons ...
│       ├── pages/       Home, SearchResults, TripPage, Checkout, BookingDetail, MyBookings, Auth, Profile, Support, Static
│       ├── pages/admin/ Dashboard, Catalogue, Operations, Engagement
│       ├── context/     Auth, Toast
│       └── styles/      base.css, components.css, pages.css, admin.css
├── Dockerfile, docker-compose.yml, render.yaml
└── .github/workflows/ci.yml
```

## Prerequisites

- Node.js 18+ and npm
- MongoDB 6+ (local install or a free MongoDB Atlas cluster)
- Optional: Razorpay test account, Cloudinary account, SMTP credentials

## Quick start (local)

```bash
# 1. Install everything
npm run install:all

# 2. Configure the backend
cp backend/.env.example backend/.env
#   edit backend/.env  -> set MONGO_URI, JWT_SECRET, Razorpay test keys

# 3. (optional) configure the frontend
cp frontend/.env.example frontend/.env

# 4. Seed demo data (cities, routes, 600+ buses, operators, users, coupons, reviews, schedules, demo bookings)
npm run seed          # additive and safe to re-run
npm run seed:reset    # wipes and re-seeds

# 5. Run (two terminals)
npm run dev:backend   # http://localhost:5000
npm run dev:frontend  # http://localhost:3000  (proxies /api to :5000)
```

### Demo credentials (created by the seeder)

| Role     | Email               | Password     |
|----------|---------------------|--------------|
| Admin    | admin@yatrika.in    | Admin@12345  |
| Customer | demo@yatrika.in     | Demo@12345   |

Change them via `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `DEMO_EMAIL`, `DEMO_PASSWORD` in `backend/.env`, and **never use these in production**.

Seed volume: 42 cities, 186 routes, 25 operators, 636 buses (min. 3 per route). Sample routes include Indore → Bhopal / Ujjain / Pune / Mumbai / Ahmedabad. Schedules for the next 3 days are pre-generated; any other date is generated on first search.

## Environment variables

Set `DEMO_SITE=true` only on a public demo deployment: it keeps simulated payments available when `NODE_ENV=production` and no Razorpay keys are set.

### backend/.env

| Variable | Purpose |
|---|---|
| `NODE_ENV`, `PORT` | Runtime mode and port (default 5000) |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Token signing (must be changed in production) |
| `CLIENT_URL` | Allowed CORS origin(s), comma separated |
| `SERVE_CLIENT` | `true` = backend also serves `frontend/build` (single-service deploy) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Razorpay (use **test** keys) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Email. If unset, emails are printed to the console |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Bus photo uploads |
| `SEAT_LOCK_MINUTES`, `MAX_SEATS_PER_BOOKING` | Lock duration (default 5) and booking size limit |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `DEMO_EMAIL`, `DEMO_PASSWORD` | Seeded account credentials |

See `backend/.env.example` for the complete, commented list.

### frontend/.env

| Variable | Purpose |
|---|---|
| `REACT_APP_API_URL` | API base (default `/api`; set to full URL when hosting frontend separately) |
| `REACT_APP_SOCKET_URL` | Socket.IO origin (defaults to the page origin / API origin) |

Never commit `.env` files. Only the `.env.example` files are tracked.

## Demo mode (no Razorpay keys needed)

While `RAZORPAY_KEY_ID` is empty and `NODE_ENV` is not `production`, checkout shows a **Demo payment** notice and confirms the booking with a simulated payment. You can then see the e-ticket, QR code and PDF. Add real test keys and the real Razorpay popup is used instead. Set `DEMO_PAYMENTS=false` to turn demo payments off.

`DEMO_OCCUPANCY=true` makes new trips start partly booked, with about 1 in 12 sold out.

If you ever see every bus as "Sold out", restart the backend. It removes stale indexes from older projects and creates any missing seats automatically.

## Razorpay setup (test mode)

1. Create a Razorpay account and copy **Test** key id/secret into `backend/.env`.
2. Webhook: Dashboard → Settings → Webhooks → add `https://<your-api>/api/payments/webhook`, events `payment.captured`, `payment.failed`, `refund.processed`; set a secret and put it in `RAZORPAY_WEBHOOK_SECRET`. For local testing expose port 5000 with a tunnel (ngrok / cloudflared).
3. Test card: `4111 1111 1111 1111`, any future expiry, any CVV; or test UPI `success@razorpay`.

Payment confirmation happens only after the backend verifies the HMAC signature and cross-checks the payment with Razorpay. The webhook and a reconcile endpoint cover the case where the browser closes mid-payment.

## How double booking is prevented

- Every seat of every trip is its own document (`Seat`), with a unique index on `{schedule, seatNumber}`.
- Locking uses an atomic per-seat compare-and-set (`available` or expired lock → `locked`). If any seat fails, the ones already taken are rolled back (all-or-nothing). This works on standalone MongoDB — no replica set or transactions required.
- Locks last 5 minutes; expired locks count as available immediately and a cleanup job releases them every 30 seconds.
- Booking confirmation is also a CAS on booking status (`pending_payment → confirming → confirmed`). A payment arriving after the lock expired tries to re-book the seats, otherwise it is refunded automatically. Duplicate payments are refunded.

## Fare and refund rules

- GST 5% on (base − discount); convenience fee 2% of base, clamped to ₹15–₹60.
- Refund by time before departure: ≥24h 90%, 12–24h 75%, 6–12h 50%, 2–6h 25%, <2h 0%. Convenience fee is non-refundable. Admin/operator cancellations refund 100%.

## Security

- Passwords hashed with bcrypt; JWTs are rejected after a password change
- Admin routes protected by role middleware
- Zod validation on the main customer endpoints and removal of MongoDB operator keys from input
- Helmet, CORS origin checks and stricter rate limiting on auth routes
- Payment and webhook signatures verified on the server

## Tests

```bash
cd backend
npx jest tests/unit.test.js          # pure unit tests, no database
npm test                             # unit + API integration (uses mongodb-memory-server)
MONGO_URI_TEST=mongodb://localhost:27017/yatrika_test npm test   # use your own MongoDB
SKIP_DB_TESTS=true npm test          # skip DB-backed tests
```

Frontend: `cd frontend && CI=true npm run build` compiles with warnings treated as errors.

## Deployment

**Option A – single service (Render, Railway, any VPS)**
`render.yaml` is included. It builds the frontend, runs the backend with `SERVE_CLIENT=true`, so one URL serves both app and API. Set the environment variables above and use a MongoDB Atlas `MONGO_URI`.

**Option B – Docker**
```bash
docker compose up --build   # mongo + app on http://localhost:5000
docker compose exec api node seed/seed.js
```

**Option C – split hosting**
- Backend on Render/Railway: set `CLIENT_URL=https://your-frontend`.
- Frontend on Vercel/Netlify: set `REACT_APP_API_URL=https://your-api/api` and `REACT_APP_SOCKET_URL=https://your-api`. `vercel.json` and `public/_redirects` handle SPA routing.

Atlas checklist: create a cluster, add a database user, allow your host's IP (or 0.0.0.0/0 for hobby use), copy the SRV string into `MONGO_URI`, then run the seed once against it.

## API overview

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/register`, `/login`, `/forgot-password`, `/reset-password/:token`; `GET /me`, `PUT /profile`, `PUT /change-password`, saved passengers, `DELETE /account` |
| Search | `GET /api/buses/cities`, `/home`, `/search`, `/schedule/:scheduleId` |
| Seats | `GET /api/seats/:scheduleId`, `POST /api/seats/lock`, `GET /:scheduleId/my-lock`, `DELETE /:scheduleId/lock` |
| Bookings | `POST /api/bookings`, `GET /mine`, `GET /:id`, `POST /:id/cancel`, `GET /:id/ticket.pdf` |
| Payments | `GET /config`, `POST /create-order`, `/demo-pay`, `/verify`, `/failed`, `/webhook`, `GET /status/:bookingId` |
| Misc | coupons, reviews, support, notifications, `GET /api/tickets/verify/:pnr` |
| Admin | `/api/admin/*` (dashboard, cities, routes, buses, schedules, bookings, payments, refunds, coupons, reviews, support, users, reports) |

## Known limitations

- Many admin create and update endpoints rely on field picking and Mongoose validation, not Zod.
- There are no frontend tests.
- The JWT is stored in localStorage, so an XSS bug could expose it.
- The seeder has default admin credentials; set `ADMIN_PASSWORD` before seeding a public database.

- Fixed seat layouts (seater 2+2 and two-deck sleeper); no custom layout editor.
- Operators are embedded data on buses, not separate logins.
- Emails need SMTP; without it they are logged to the console.
- Real payment flows need your own Razorpay test keys.

## License

MIT
