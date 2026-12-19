const mongoose = require('mongoose');
const env = require('./env');

mongoose.set('strictQuery', true);

/**
 * Makes the collection indexes match the schemas. This drops leftover indexes from an older project that
 * used the same database name (for example a unique "bookingId" index), which otherwise breaks seeding and
 * silently stops seats from being created.
 */
async function cleanIndexes() {
  const models = ['User', 'City', 'Route', 'Bus', 'Schedule', 'Seat', 'Booking', 'Payment', 'Coupon', 'Review', 'Support', 'Notification'];
  for (const name of models) {
    try {
      // eslint-disable-next-line global-require, import/no-dynamic-require
      const Model = require(`../models/${name}`);
      // eslint-disable-next-line no-await-in-loop
      const dropped = await Model.syncIndexes();
      if (dropped && dropped.length) console.log(`[db] ${name}: removed stale indexes ${dropped.join(', ')}`);
    } catch (e) {
      console.warn(`[db] could not sync indexes for ${name}: ${e.message}`);
    }
  }
}

async function connectDB(uri = env.mongoUri) {
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    console.log(`[db] MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
    if (env.syncIndexes) await cleanIndexes();
  } catch (err) {
    console.error('[db] MongoDB connection failed:', err.message);
    throw err;
  }
  return mongoose.connection;
}

async function disconnectDB() {
  await mongoose.disconnect();
}

module.exports = { connectDB, disconnectDB };
