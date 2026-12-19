const mongoose = require('mongoose');

const supportSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true },
    mobile: { type: String, default: '' },
    category: {
      type: String,
      enum: ['booking', 'payment', 'refund', 'cancellation', 'bus', 'account', 'other'],
      default: 'other',
    },
    subject: { type: String, required: true, trim: true, maxlength: 140 },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    pnr: { type: String, default: '', uppercase: true, trim: true },
    status: { type: String, enum: ['open', 'in_progress', 'resolved'], default: 'open', index: true },
    replies: {
      type: [
        {
          by: { type: String, enum: ['user', 'admin'], required: true },
          name: String,
          message: { type: String, required: true, maxlength: 3000 },
          at: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.models.Support || mongoose.model('Support', supportSchema);
