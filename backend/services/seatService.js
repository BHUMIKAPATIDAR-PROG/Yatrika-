const crypto = require('crypto');
const Seat = require('../models/Seat');
const Schedule = require('../models/Schedule');
const Booking = require('../models/Booking');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { emitSeatUpdate } = require('./socket');

const lockMs = () => env.seatLockMinutes * 60 * 1000;

const UNLOCK = {
  $set: { status: 'available' },
  $unset: { lockedBy: '', lockExpiresAt: '', lockToken: '' },
};

/** A lock whose time has run out is treated as available everywhere. */
const effectiveStatus = (seat, now = new Date()) =>
  seat.status === 'locked' && seat.lockExpiresAt && new Date(seat.lockExpiresAt) <= now ? 'available' : seat.status;

async function broadcast(scheduleId, seatNumbers) {
  if (!seatNumbers.length) return;
  const seats = await Seat.find({ schedule: scheduleId, seatNumber: { $in: seatNumbers } })
    .select('seatNumber status lockExpiresAt')
    .lean();
  const now = new Date();
  emitSeatUpdate(
    scheduleId,
    seats.map((s) => ({ seatNumber: s.seatNumber, status: effectiveStatus(s, now) }))
  );
}

async function getSeatMap(scheduleId, userId) {
  const seats = await Seat.find({ schedule: scheduleId }).lean();
  const now = new Date();
  const uid = userId ? String(userId) : null;
  return seats
    .map((s) => {
      const status = effectiveStatus(s, now);
      return {
        seatNumber: s.seatNumber,
        deck: s.deck,
        row: s.row,
        col: s.col,
        position: s.position,
        price: s.price,
        status,
        mine: Boolean(uid && status === 'locked' && String(s.lockedBy) === uid),
      };
    })
    .sort((a, b) => a.deck.localeCompare(b.deck) || a.row - b.row || a.col - b.col);
}

async function getMyLock(scheduleId, userId) {
  const now = new Date();
  const seats = await Seat.find({
    schedule: scheduleId,
    status: 'locked',
    lockedBy: userId,
    lockExpiresAt: { $gt: now },
  }).lean();
  if (!seats.length) return { seats: [], expiresAt: null };
  const expiresAt = new Date(Math.min(...seats.map((s) => new Date(s.lockExpiresAt).getTime())));
  return {
    seats: seats.map((s) => ({
      seatNumber: s.seatNumber,
      deck: s.deck,
      position: s.position,
      price: s.price,
    })),
    expiresAt,
  };
}

/** Releases every temporary lock a user holds on a schedule and expires their unpaid bookings for it. */
async function releaseUserLocks(scheduleId, userId) {
  const held = await Seat.find({ schedule: scheduleId, status: 'locked', lockedBy: userId })
    .select('seatNumber')
    .lean();
  if (held.length) {
    await Seat.updateMany({ schedule: scheduleId, status: 'locked', lockedBy: userId }, UNLOCK);
  }
  await Booking.updateMany(
    { user: userId, schedule: scheduleId, status: 'pending_payment' },
    { $set: { status: 'expired', failureReason: 'Seat selection changed' } }
  );
  await broadcast(
    scheduleId,
    held.map((s) => s.seatNumber)
  );
  return held.length;
}

/**
 * Temporarily locks seats for a user. All-or-nothing:
 * every seat is claimed with an atomic compare-and-set; if any seat is taken the
 * seats already claimed in this call are released again.
 */
async function lockSeats({ scheduleId, userId, seatNumbers }) {
  // sorted, so overlapping requests claim seats in the same order and one of them wins
  const unique = [...new Set(seatNumbers)].sort();
  if (!unique.length) throw new ApiError(400, 'Please select at least one seat.');
  if (unique.length > env.maxSeatsPerBooking) {
    throw new ApiError(400, `You can book at most ${env.maxSeatsPerBooking} seats at a time.`);
  }

  const schedule = await Schedule.findById(scheduleId).lean();
  if (!schedule || schedule.status !== 'scheduled') throw new ApiError(404, 'This trip is not available.');
  if (new Date(schedule.departureAt) <= new Date()) throw new ApiError(400, 'This bus has already departed.');

  const existing = await Seat.countDocuments({ schedule: scheduleId, seatNumber: { $in: unique } });
  if (existing !== unique.length) throw new ApiError(400, 'One or more selected seats do not exist.');

  await releaseUserLocks(scheduleId, userId);

  const now = new Date();
  const lockExpiresAt = new Date(now.getTime() + lockMs());
  const lockToken = crypto.randomUUID();
  const acquired = [];

  for (const seatNumber of unique) {
    // eslint-disable-next-line no-await-in-loop
    const res = await Seat.updateOne(
      {
        schedule: scheduleId,
        seatNumber,
        $or: [{ status: 'available' }, { status: 'locked', lockExpiresAt: { $lte: now } }],
      },
      { $set: { status: 'locked', lockedBy: userId, lockExpiresAt, lockToken } }
    );
    if (res.modifiedCount !== 1) {
      if (acquired.length) {
        // eslint-disable-next-line no-await-in-loop
        await Seat.updateMany({ schedule: scheduleId, lockToken, seatNumber: { $in: acquired } }, UNLOCK);
      }
      // eslint-disable-next-line no-await-in-loop
      await broadcast(scheduleId, unique);
      throw new ApiError(409, `Seat ${seatNumber} was just taken by another traveller. Please choose a different seat.`, {
        seat: seatNumber,
      });
    }
    acquired.push(seatNumber);
  }

  await broadcast(scheduleId, acquired);
  return { seats: acquired, expiresAt: lockExpiresAt, lockSeconds: Math.round(lockMs() / 1000) };
}

/** Permanently books the seats of a booking (locked-by-user, free, or expired-lock seats only). */
async function bookSeatsForBooking(booking) {
  const now = new Date();
  const done = [];
  for (const s of booking.seats) {
    // eslint-disable-next-line no-await-in-loop
    const res = await Seat.updateOne(
      {
        schedule: booking.schedule,
        seatNumber: s.seatNumber,
        $or: [
          { status: 'locked', lockedBy: booking.user },
          { status: 'available' },
          { status: 'locked', lockExpiresAt: { $lte: now } },
        ],
      },
      { $set: { status: 'booked', booking: booking._id }, $unset: { lockedBy: '', lockExpiresAt: '', lockToken: '' } }
    );
    if (res.modifiedCount !== 1) {
      if (done.length) {
        // eslint-disable-next-line no-await-in-loop
        await Seat.updateMany(
          { schedule: booking.schedule, seatNumber: { $in: done }, booking: booking._id },
          { $set: { status: 'available' }, $unset: { booking: '' } }
        );
        // eslint-disable-next-line no-await-in-loop
        await broadcast(booking.schedule, done);
      }
      return false;
    }
    done.push(s.seatNumber);
  }
  await broadcast(
    booking.schedule,
    booking.seats.map((s) => s.seatNumber)
  );
  return true;
}

/** Frees the seats of a cancelled booking. */
async function releaseBookedSeats(booking) {
  await Seat.updateMany(
    { schedule: booking.schedule, booking: booking._id, status: 'booked' },
    { $set: { status: 'available' }, $unset: { booking: '' } }
  );
  await broadcast(
    booking.schedule,
    booking.seats.map((s) => s.seatNumber)
  );
}

/** Background job: expire timed-out locks and stale unpaid bookings. */
async function cleanupExpired() {
  const now = new Date();
  const expired = await Seat.find({ status: 'locked', lockExpiresAt: { $lte: now } })
    .select('schedule seatNumber')
    .lean();
  if (expired.length) {
    await Seat.updateMany({ _id: { $in: expired.map((s) => s._id) }, status: 'locked', lockExpiresAt: { $lte: now } }, UNLOCK);
    const bySchedule = new Map();
    expired.forEach((s) => {
      const k = String(s.schedule);
      if (!bySchedule.has(k)) bySchedule.set(k, []);
      bySchedule.get(k).push(s.seatNumber);
    });
    for (const [sid, nums] of bySchedule) {
      // eslint-disable-next-line no-await-in-loop
      await broadcast(sid, nums);
    }
  }
  // Unpaid bookings are kept 10 extra minutes so a payment that completes just after the
  // lock expiry can still be reconciled, then marked expired.
  const graceCutoff = new Date(now.getTime() - 10 * 60 * 1000);
  await Booking.updateMany(
    { status: 'pending_payment', expiresAt: { $lte: graceCutoff } },
    { $set: { status: 'expired', failureReason: 'Payment not completed in time' } }
  );
  return expired.length;
}

module.exports = {
  effectiveStatus,
  getSeatMap,
  getMyLock,
  lockSeats,
  releaseUserLocks,
  bookSeatsForBooking,
  releaseBookedSeats,
  cleanupExpired,
};
