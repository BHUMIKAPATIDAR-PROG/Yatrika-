const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const Schedule = require('../models/Schedule');
const seatService = require('../services/seatService');

exports.map = asyncHandler(async (req, res) => {
  const schedule = await Schedule.findById(req.params.scheduleId).select('_id').lean();
  if (!schedule) throw new ApiError(404, 'Trip not found.');
  const seats = await seatService.getSeatMap(req.params.scheduleId, req.user && req.user._id);
  res.json({ success: true, seats });
});

exports.lock = asyncHandler(async (req, res) => {
  const { scheduleId, seats } = req.body;
  const result = await seatService.lockSeats({ scheduleId, userId: req.user._id, seatNumbers: seats });
  res.json({ success: true, message: 'Seats held for you.', ...result });
});

exports.release = asyncHandler(async (req, res) => {
  const released = await seatService.releaseUserLocks(req.params.scheduleId, req.user._id);
  res.json({ success: true, released });
});

exports.myLock = asyncHandler(async (req, res) => {
  const lock = await seatService.getMyLock(req.params.scheduleId, req.user._id);
  res.json({ success: true, ...lock, serverTime: new Date() });
});
