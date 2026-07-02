/**
 * socketHandler.js — Socket.io initialization, authentication, rooms, and event broadcasting.
 *
 * Architecture:
 *   This module stores the Socket.io `io` instance as a module-level variable.
 *   initSocket() is called ONCE in server.js to create and configure it.
 *   emitToOrg() is imported by controllers and services to broadcast events.
 *
 *   Why module-level store instead of exporting io from server.js:
 *     Exporting io from server.js and importing it in controllers creates a
 *     circular dependency: server.js → routes → controllers → server.js.
 *     Node.js partially resolves circular deps but the result is unpredictable.
 *     Storing io here (in socketHandler) breaks the cycle — nothing in this
 *     file imports from server.js or the route/controller chain.
 *
 * Room naming convention:
 *   Every user currently viewing org "6650a1b2..." joins room "6650a1b2...".
 *   We use the MongoDB ObjectId string directly as the room name.
 *   io.to(orgId.toString()).emit(...) broadcasts only to that org's viewers.
 *
 * Events emitted by the server (client listens for these):
 *   task:created   — a new task was created in the org
 *   task:updated   — a task's fields changed
 *   task:deleted   — a task was permanently deleted
 *   activity:new   — a new activity log entry was recorded
 *   member:added   — a new member was added to the org
 */

const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

// ─── MODULE-LEVEL STATE ───────────────────────────────────────────────────────
// `io` is stored here after initSocket() runs.
// Any function in this module can use it.
// Any other module can import emitToOrg() and broadcast events
// without needing a direct reference to `io`.
let io = null;

// ─── INITIALIZE SOCKET.IO ─────────────────────────────────────────────────────

/**
 * Attaches Socket.io to the existing HTTP server and configures:
 *   - CORS for WebSocket connections (separate from Express CORS)
 *   - JWT authentication middleware (runs before every connection is accepted)
 *   - Connection handler (room joining, disconnect logging)
 *
 * Must be called once in server.js after http.createServer(app) and before server.listen().
 *
 * @param {http.Server} httpServer - The Node.js HTTP server instance (from http.createServer)
 * @returns {Server} The configured Socket.io server instance
 */
const initSocket = (httpServer) => {
  // Create the Socket.io server.
  // We pass the httpServer so Socket.io can intercept HTTP upgrade requests.
  // When a browser requests to upgrade from HTTP to WebSocket, Socket.io intercepts
  // the HTTP handshake before Express even sees it.
  io = new Server(httpServer, {
    // Socket.io needs its own CORS configuration.
    // This is separate from the Express cors() middleware.
    // Reason: WebSocket upgrade requests are handled by Socket.io's transport layer,
    // not by Express route handlers, so Express's CORS middleware does not apply.
    cors: {
  // Array of allowed origins, not a fallback chain.
  // 'null' here is the STRING "null" — that is the literal Origin header
  // browsers send when a page is opened via file:// (like socket-test.html).
  origin: [
    process.env.CLIENT_URL || 'http://localhost:5173',
    'null',
  ],
  methods: ['GET', 'POST'],
  credentials: true,
},

    // pingTimeout: how many milliseconds before the server considers a client disconnected
    // if it has not received a ping response. Default is 20000ms (20s).
    // A lower value detects dead connections faster but causes more false disconnects on slow networks.
    pingTimeout: 60000, // 60 seconds — generous for mobile users on poor connections

    // pingInterval: how often the server sends a ping to check if the client is alive.
    // Default is 25000ms. Combined with pingTimeout: a client gets 60s to respond to each 25s ping.
    pingInterval: 25000,
  });

  // ── AUTHENTICATION MIDDLEWARE ──────────────────────────────────────────────
  // io.use() registers middleware that runs for EVERY new socket connection attempt,
  // before the 'connection' event fires. Same concept as Express app.use().
  //
  // The middleware receives (socket, next) — exactly like Express (req, res, next)
  // but for socket connections.
  //
  // If next() is called: connection is accepted.
  // If next(error) is called: connection is rejected, client receives the error.
  io.use(async (socket, next) => {
    try {
      // The client sends auth data during the connection handshake.
      // Frontend code: io('http://localhost:5000', { auth: { token: jwt, orgId: id } })
      // socket.handshake.auth is the object the client passed.
      const token = socket.handshake.auth?.token;

      if (!token) {
        // No token provided — reject the connection before it is established.
        // The client receives an error event with this message.
        return next(new Error('Authentication required. Please log in.'));
      }

      // Verify the JWT token, same as our HTTP protect middleware.
      // jwt.verify() throws if the token is invalid or expired.
      let decoded;
      try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
      } catch (jwtError) {
        if (jwtError.name === 'TokenExpiredError') {
          return next(new Error('Token expired. Please log in again.'));
        }
        return next(new Error('Invalid token. Please log in again.'));
      }

      // Look up the user in the database to ensure they still exist.
      // This also gives us the current user data (name, etc.) for logging.
      const user = await User.findById(decoded.id).select('name email avatar');
      if (!user) {
        return next(new Error('User account not found. Please register.'));
      }

      // Attach the user to socket.data — this persists for the socket's entire lifetime.
      // socket.data is Socket.io's officially supported place to store per-socket state.
      // It persists across reconnections (unlike socket.user which would reset).
      socket.data.user = user;

      // Allow the connection to proceed.
      next();
    } catch (error) {
      // Unexpected errors (DB connection failure, etc.) — reject the connection.
      console.error('[Socket] Auth middleware error:', error.message);
      next(new Error('Connection authentication failed.'));
    }
  });

  // ── CONNECTION HANDLER ─────────────────────────────────────────────────────
  // This event fires for every successfully authenticated socket connection.
  // By the time this runs, socket.data.user is guaranteed to be populated
  // (the auth middleware above ensures this).
  io.on('connection', (socket) => {
    const user = socket.data.user;

    // The client sends the orgId it is currently viewing in the auth object.
    // We use this to join the correct room immediately upon connection.
    const orgId = socket.handshake.auth?.orgId;

    if (orgId) {
      // socket.join() adds this socket to the named room.
      // All future io.to(orgId).emit() calls will reach this socket.
      socket.join(orgId.toString());
      console.log(
        `[Socket] ${user.name} (${socket.id}) connected → joined room ${orgId}`
      );
    } else {
      console.log(
        `[Socket] ${user.name} (${socket.id}) connected (no org room)`
      );
    }

    // ── DYNAMIC ROOM MANAGEMENT ─────────────────────────────────────────────
    // Some clients (like the dashboard which shows multiple orgs) may want to
    // join or leave rooms dynamically without reconnecting.
    //
    // Client emits: socket.emit('join:org', { orgId: 'abc123' })
    // Server puts that socket in room 'abc123'.
    socket.on('join:org', ({ orgId: newOrgId }) => {
      if (!newOrgId) return;
      socket.join(newOrgId.toString());
      console.log(`[Socket] ${user.name} joined room ${newOrgId}`);
    });

    // Client emits: socket.emit('leave:org', { orgId: 'abc123' })
    // Server removes that socket from room 'abc123'.
    socket.on('leave:org', ({ orgId: leftOrgId }) => {
      if (!leftOrgId) return;
      socket.leave(leftOrgId.toString());
      console.log(`[Socket] ${user.name} left room ${leftOrgId}`);
    });

    // ── DISCONNECT HANDLER ───────────────────────────────────────────────────
    // Fires when the socket closes for any reason:
    //   - Browser tab closed
    //   - User navigated away
    //   - Network dropped
    //   - Server-side disconnect
    //
    // Socket.io automatically removes the socket from all rooms on disconnect.
    // We only need to log here — no manual cleanup required.
    socket.on('disconnect', (reason) => {
      console.log(
        `[Socket] ${user.name} (${socket.id}) disconnected — reason: ${reason}`
      );
      // reason examples: 'transport close' (network drop), 'server namespace disconnect'
      // (intentional server-side kick), 'transport error' (connection error)
    });
  });

  console.log('[Socket] Socket.io initialized');
  return io;
};

// ─── EMIT TO ORG ROOM ─────────────────────────────────────────────────────────

/**
 * Broadcasts a named event and payload to ALL sockets currently in the org's room.
 * Called by controllers and services after state-changing operations.
 *
 * Design: emitToOrg does NOT throw on failure. Real-time is supplementary —
 * if the broadcast fails (io not yet initialized, network issue), the REST API
 * response is already sent. The client can always re-fetch via HTTP if needed.
 *
 * @param {string|ObjectId} orgId     - The organization's MongoDB _id (used as room name)
 * @param {string}          eventName - Event name clients listen for (e.g. 'task:created')
 * @param {Object}          data      - Payload serialized to JSON and sent to all room members
 * @returns {void}
 */
const emitToOrg = (orgId, eventName, data) => {
  // Guard: if initSocket() has not been called yet, io is null.
  // This can happen in tests or if called during server startup before Socket.io is ready.
  if (!io) {
    console.warn(
      `[Socket] emitToOrg called before Socket.io initialized — event "${eventName}" dropped`
    );
    return;
  }

  // io.to(room) selects all sockets in that room.
  // .emit(eventName, data) sends the event to each of those sockets.
  // The data is automatically serialized to JSON by Socket.io.
  io.to(orgId.toString()).emit(eventName, data);
};

module.exports = { initSocket, emitToOrg };