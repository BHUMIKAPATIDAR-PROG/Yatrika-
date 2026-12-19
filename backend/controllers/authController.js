const crypto = require('crypto');
const User = require('../models/User');
const Booking = require('../models/Booking');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const env = require('../config/env');
const { signToken } = require('../middleware/auth');
const email = require('../services/emailService');

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const publicUser = (u) => (u.toJSON ? u.toJSON() : u);

exports.register = asyncHandler(async (req, res) => {
  const { name, email: mail, mobile, password } = req.body;
  if (await User.findOne({ email: mail })) throw new ApiError(409, 'An account with this email already exists. Please log in.');
  const user = await User.create({ name, email: mail, mobile, password, role: 'user' });
  email.sendWelcome(user).catch(() => {});
  res.status(201).json({ success: true, message: 'Account created successfully.', token: signToken(user), user: publicUser(user) });
});

exports.login = asyncHandler(async (req, res) => {
  const { email: mail, password } = req.body;
  const user = await User.findOne({ email: mail }).select('+password');
  if (!user || !user.isActive || !(await user.comparePassword(password))) {
    throw new ApiError(401, 'Incorrect email or password.');
  }
  if (user.isBlocked) throw new ApiError(403, 'Your account has been blocked. Please contact support.');
  user.lastLoginAt = new Date();
  await User.updateOne({ _id: user._id }, { lastLoginAt: user.lastLoginAt });
  res.json({ success: true, message: 'Welcome back!', token: signToken(user), user: publicUser(user) });
});

exports.me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: publicUser(req.user) });
});

exports.forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email, isActive: true });
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    user.resetTokenHash = sha256(token);
    user.resetTokenExpires = new Date(Date.now() + 30 * 60 * 1000);
    await user.save({ validateBeforeSave: false });
    await email.sendPasswordReset(user, `${env.primaryClientUrl}/reset-password/${token}`);
  }
  // identical response whether or not the account exists (prevents email enumeration)
  res.json({ success: true, message: 'If an account exists for this email, a password reset link has been sent.' });
});

exports.resetPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({
    resetTokenHash: sha256(req.params.token),
    resetTokenExpires: { $gt: new Date() },
  }).select('+password +resetTokenHash +resetTokenExpires');
  if (!user) throw new ApiError(400, 'This reset link is invalid or has expired. Please request a new one.');
  user.password = req.body.password;
  user.resetTokenHash = undefined;
  user.resetTokenExpires = undefined;
  await user.save();
  res.json({ success: true, message: 'Password updated. You are now logged in.', token: signToken(user), user: publicUser(user) });
});

exports.updateProfile = asyncHandler(async (req, res) => {
  const { name, mobile, gender, dob } = req.body;
  const u = req.user;
  u.name = name;
  u.mobile = mobile;
  if (gender !== undefined) u.gender = gender;
  if (dob !== undefined) u.dob = dob ? new Date(dob) : undefined;
  await u.save();
  res.json({ success: true, message: 'Profile updated.', user: publicUser(u) });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(req.body.currentPassword))) throw new ApiError(400, 'Current password is incorrect.');
  if (req.body.currentPassword === req.body.newPassword) throw new ApiError(400, 'New password must be different.');
  user.password = req.body.newPassword;
  await user.save();
  res.json({ success: true, message: 'Password changed.', token: signToken(user) });
});

exports.addPassenger = asyncHandler(async (req, res) => {
  if (req.user.savedPassengers.length >= 10) throw new ApiError(400, 'You can save up to 10 passengers.');
  req.user.savedPassengers.push(req.body);
  await req.user.save();
  res.status(201).json({ success: true, message: 'Passenger saved.', savedPassengers: req.user.savedPassengers });
});

exports.updatePassenger = asyncHandler(async (req, res) => {
  const p = req.user.savedPassengers.id(req.params.id);
  if (!p) throw new ApiError(404, 'Passenger not found.');
  p.set(req.body);
  await req.user.save();
  res.json({ success: true, message: 'Passenger updated.', savedPassengers: req.user.savedPassengers });
});

exports.deletePassenger = asyncHandler(async (req, res) => {
  const p = req.user.savedPassengers.id(req.params.id);
  if (!p) throw new ApiError(404, 'Passenger not found.');
  p.deleteOne();
  await req.user.save();
  res.json({ success: true, message: 'Passenger removed.', savedPassengers: req.user.savedPassengers });
});

/** Account deletion: anonymises personal data, keeps booking records for accounting. */
exports.deleteAccount = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (user.role === 'admin') throw new ApiError(403, 'Admin accounts cannot be deleted here.');
  if (!(await user.comparePassword(req.body.password))) throw new ApiError(400, 'Password is incorrect.');
  const upcoming = await Booking.countDocuments({ user: user._id, status: 'confirmed', departureAt: { $gt: new Date() } });
  if (upcoming) throw new ApiError(409, 'You have upcoming trips. Please cancel them before deleting your account.');
  user.name = 'Deleted user';
  user.email = `deleted_${user._id}@deleted.yatrika.invalid`;
  user.mobile = '';
  user.savedPassengers = [];
  user.isActive = false;
  user.passwordChangedAt = new Date();
  await user.save();
  res.json({ success: true, message: 'Your account has been deleted.' });
});
