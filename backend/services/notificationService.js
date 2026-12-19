const Notification = require('../models/Notification');
const { emitToUser } = require('./socket');

/** Creates an in-app notification and pushes it live over Socket.IO. Never throws. */
async function notify(userId, { type = 'system', title, message, link = '' }) {
  try {
    const n = await Notification.create({ user: userId, type, title, message, link });
    emitToUser(userId, 'notification:new', n.toObject());
    return n;
  } catch (err) {
    console.error('[notify] failed:', err.message);
    return null;
  }
}

module.exports = { notify };
