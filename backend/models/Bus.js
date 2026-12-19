const mongoose = require('mongoose');

const pointSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    landmark: { type: String, default: '', trim: true },
    // minutes relative to the bus' scheduled departure (boarding, usually <= 0)
    // or relative to the arrival (dropping, usually <= 0 meaning earlier than arrival)
    offsetMin: { type: Number, default: 0 },
  },
  { _id: true }
);

const busSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    busNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    operator: {
      name: { type: String, required: true, trim: true },
      phone: { type: String, default: '' },
      email: { type: String, default: '' },
      about: { type: String, default: '' },
      since: { type: Number },
    },
    route: { type: mongoose.Schema.Types.ObjectId, ref: 'Route', required: true, index: true },
    busType: { type: String, enum: ['Seater', 'Sleeper', 'Semi-Sleeper'], required: true },
    isAC: { type: Boolean, default: true },
    layout: { type: String, enum: ['seater', 'sleeper'], required: true },
    departureTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    durationMin: { type: Number, required: true, min: 10 },
    basePrice: { type: Number, required: true, min: 50 },
    boardingPoints: { type: [pointSchema], default: [] },
    droppingPoints: { type: [pointSchema], default: [] },
    amenities: { type: [String], default: [] },
    photos: {
      type: [{ url: { type: String, required: true }, publicId: { type: String, default: '' } }],
      default: [],
    },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

busSchema.index({ 'operator.name': 1 });

module.exports = mongoose.models.Bus || mongoose.model('Bus', busSchema);
