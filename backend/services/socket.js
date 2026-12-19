const { Server } = require('socket.io');
const env = require('../config/env');
const { resolveUser } = require('../middleware/auth');

let io = null;

function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: env.clientUrls, credentials: true },
  });

  io.on('connection', async (socket) => {
    // Optional auth: logged-in users join a private room for notifications.
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (token) {
      try {
        const user = await resolveUser(token);
        socket.join(`user:${user._id}`);
      } catch (e) {
        /* anonymous socket is fine for seat updates */
      }
    }

    socket.on('schedule:join', (scheduleId) => {
      if (typeof scheduleId === 'string' && /^[a-f0-9]{24}$/.test(scheduleId)) {
        socket.join(`schedule:${scheduleId}`);
      }
    });
    socket.on('schedule:leave', (scheduleId) => {
      if (typeof scheduleId === 'string') socket.leave(`schedule:${scheduleId}`);
    });
  });
  return io;
}

/** seats: [{ seatNumber, status }] where status is the *effective* status (available|locked|booked) */
function emitSeatUpdate(scheduleId, seats) {
  if (io && seats.length) io.to(`schedule:${scheduleId}`).emit('seats:update', { scheduleId: String(scheduleId), seats });
}

function emitToUser(userId, event, payload) {
  if (io) io.to(`user:${userId}`).emit(event, payload);
}

module.exports = { initSocket, emitSeatUpdate, emitToUser };
