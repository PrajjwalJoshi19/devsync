/**
 * db.js — MongoDB connection using Mongoose.
 *
 * What Mongoose connection pooling means:
 *   Connecting to MongoDB has overhead (DNS lookup, TCP handshake, auth).
 *   Mongoose creates a POOL of persistent connections when you first call
 *   mongoose.connect(). Typically 5-10 connections are kept open.
 *   Every subsequent query reuses one of those existing connections instantly.
 *   You call connectDB() ONCE at server startup, then never again.
 *   All your models (User, Task, etc.) automatically use the pool.
 *
 * Why we exit the process on failure:
 *   If we cannot connect to the database at startup, the entire application
 *   is broken — every API endpoint will fail. Continuing to run a broken
 *   server is worse than stopping it, because:
 *   1. It misleads monitoring systems into thinking the server is healthy.
 *   2. Every request fails with a confusing error instead of a clear one.
 *   3. Process managers (PM2, Render) see exit code 1 and restart the process,
 *      which gives the database another chance to connect.
 */

const mongoose = require('mongoose');

/**
 * Connects to MongoDB Atlas using the URI from environment variables.
 * Exits the entire Node process with code 1 if connection fails.
 * Should be called once at server startup, before starting to listen.
 * @returns {Promise<void>}
 */
const connectDB = async () => {
  try {
    // mongoose.connect() takes the connection string and returns a promise.
    // We await it — meaning execution pauses here until MongoDB confirms
    // the connection is established (or throws an error, caught below).
    const connection = await mongoose.connect(process.env.MONGODB_URI);

    // connection.connection is Mongoose's internal connection object.
    // connection.connection.host is the cluster hostname — useful for
    // confirming you connected to dev cluster and not accidentally prod.
    console.log(`✅ MongoDB connected: ${connection.connection.host}`);
  } catch (error) {
    // This runs if: wrong URI, wrong password, IP not whitelisted,
    // Atlas cluster is paused (free clusters pause after inactivity), etc.
    console.error(`❌ MongoDB connection failed: ${error.message}`);

    // process.exit(1) terminates the Node.js process immediately.
    // Exit code 1 = failure (by Unix convention).
    // Exit code 0 = clean intentional exit.
    process.exit(1);
  }
};

module.exports = connectDB;