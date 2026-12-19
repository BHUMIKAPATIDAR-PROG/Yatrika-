const Booking = require('../models/Booking');
const Schedule = require('../models/Schedule');
const Seat = require('../models/Seat');
const Bus = require('../models/Bus');
const ApiError = require('../utils/ApiError');
const { generatePNR } = require('../utils/pnr');
const { computeFare } = require('../utils/fare');
const { validateCoupon } = require('./couponService');

const MIN = 60000;

/**
 * Creates a `pending_payment` booking from the seats the user currently has locked.
 * The booking's fare is always computed on the server from seat prices – never trusted from the client.
 */
async function createPendingBooking(user, input) {
  const { scheduleId, passengers, contact, boardingPointId, droppingPointId, couponCode } = input;
  const now = new Date();

  const schedule = await Schedule.findById(scheduleId).lean();
  if (!schedule || schedule.status !== 'scheduled') throw new ApiError(404, 'This trip is not available.');
  if (new Date(schedule.departureAt) <= now) throw new ApiError(400, 'This bus has already departed.');
  const bus = await Bus.findById(schedule.bus).populate('route').lean();
  if (!bus) throw new ApiError(404, 'Bus not found.');

  const locked = await Seat.find({
    schedule: scheduleId,
    status: 'locked',
    lockedBy: user._id,
    lockExpiresAt: { $gt: now },
  }).lean();
  if (!locked.length) throw new ApiError(410, 'Your seat hold has expired. Please select your seats again.');

  const passengerSeats = passengers.map((p) => p.seatNumber);
  const lockedNumbers = locked.map((s) => s.seatNumber);
  const matches =
    passengerSeats.length === lockedNumbers.length &&
    new Set(passengerSeats).size === passengerSeats.length &&
    passengerSeats.every((n) => lockedNumbers.includes(n));
  if (!matches) throw new ApiError(400, 'Passenger details must be provided for every selected seat.');

  const boarding = bus.boardingPoints.find((p) => String(p._id) === String(boardingPointId));
  const dropping = bus.droppingPoints.find((p) => String(p._id) === String(droppingPointId));
  if (!boarding) throw new ApiError(400, 'Please choose a valid boarding point.');
  if (!dropping) throw new ApiError(400, 'Please choose a valid dropping point.');

  const seats = locked
    .sort((a, b) => a.deck.localeCompare(b.deck) || a.row - b.row || a.col - b.col)
    .map((s) => {
      const p = passengers.find((x) => x.seatNumber === s.seatNumber);
      return {
        seatNumber: s.seatNumber,
        deck: s.deck,
        position: s.position,
        price: s.price,
        passenger: { name: p.name, age: p.age, gender: p.gender },
      };
    });
  const baseFare = seats.reduce((sum, s) => sum + s.price, 0);

  let discount = 0;
  let coupon;
  if (couponCode) {
    const v = await validateCoupon({ code: couponCode, amount: baseFare, userId: user._id });
    discount = v.discount;
    coupon = { code: v.coupon.code, description: v.coupon.title };
  }
  const fare = computeFare(baseFare, discount);
  const expiresAt = new Date(Math.min(...locked.map((s) => new Date(s.lockExpiresAt).getTime())));

  // any earlier unpaid booking of this user on the same trip is superseded
  await Booking.updateMany(
    { user: user._id, schedule: scheduleId, status: 'pending_payment' },
    { $set: { status: 'expired', failureReason: 'Superseded by a new booking attempt' } }
  );

  const doc = {
    user: user._id,
    schedule: schedule._id,
    bus: bus._id,
    route: schedule.route,
    fromName: bus.route.fromName,
    toName: bus.route.toName,
    busName: bus.name,
    operatorName: bus.operator.name,
    busType: bus.busType,
    isAC: bus.isAC,
    journeyDate: schedule.date,
    departureAt: schedule.departureAt,
    arrivalAt: schedule.arrivalAt,
    boarding: {
      name: boarding.name,
      landmark: boarding.landmark,
      time: new Date(new Date(schedule.departureAt).getTime() + boarding.offsetMin * MIN),
    },
    dropping: {
      name: dropping.name,
      landmark: dropping.landmark,
      time: new Date(new Date(schedule.arrivalAt).getTime() + dropping.offsetMin * MIN),
    },
    seats,
    contact,
    fare,
    coupon,
    status: 'pending_payment',
    expiresAt,
  };

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      return await Booking.create({ ...doc, pnr: generatePNR() });
    } catch (err) {
      if (err.code === 11000 && err.keyPattern && err.keyPattern.pnr) continue; // PNR collision: retry
      throw err;
    }
  }
  throw new ApiError(500, 'Could not generate a booking reference. Please try again.');
}

module.exports = { createPendingBooking };
