/**
 * server.js — DevSync API Server Entry Point
 *
 * Session 11 change: removed the hardcoded 'https://devsync.vercel.app'
 * placeholder from allowedOrigins. CLIENT_URL (set in Render's environment
 * variables) is now the single source of truth for which frontend origin
 * is allowed to call this API. In development it points to localhost:5173;
 * in production it points to the real Vercel URL.
 */

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const http = require('http');
const session = require('express-session');
const passport = require('./config/passport');
const { initSocket } = require('./socket/socketHandler');

const connectDB = require('./config/db');
const errorHandler = require('./middleware/errorHandler');
const authRoutes = require('./routes/authRoutes');
const orgRoutes = require('./routes/orgRoutes');
const projectRoutes = require('./routes/projectRoutes');
const taskRoutes = require('./routes/taskRoutes');

connectDB();

const app = express();

// ─── CORS ─────────────────────────────────────────────────────────────────────
// CLIENT_URL is the only allowed frontend origin. It is set in .env locally
// and in Render's environment variables in production. filter(Boolean) removes
// it from the array if it's somehow unset, rather than passing undefined through.
const allowedOrigins = [process.env.CLIENT_URL].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error(`CORS: Origin '${origin}' is not allowed.`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// ─── BODY PARSERS ─────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: false }));

// ─── SESSION (for Passport OAuth handshake only) ──────────────────────────────
app.use(
  session({
    secret: process.env.JWT_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === 'production',
      httpOnly: true,
      maxAge: 10 * 60 * 1000,
    },
  })
);

// ─── PASSPORT ─────────────────────────────────────────────────────────────────
app.use(passport.initialize());
app.use(passport.session());

// ─── REQUEST LOGGER (development only) ────────────────────────────────────────
if (process.env.NODE_ENV === 'development') {
  app.use((req, res, next) => {
    console.log(`📨 [${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
    next();
  });
}

// ─── HEALTH CHECK ─────────────────────────────────────────────────────────────
app.get('/api/v1/health', (req, res) => {
  return res.status(200).json({
    success: true,
    data: {
      status: 'DevSync API is running',
      environment: process.env.NODE_ENV,
      timestamp: new Date().toISOString(),
      uptime: `${Math.floor(process.uptime())} seconds`,
      version: '1.0.0',
    },
  });
});

// ─── DEVELOPMENT: OAUTH TOKEN DISPLAY (never exists in production) ───────────
if (process.env.NODE_ENV === 'development') {
  app.get('/api/v1/auth/token-display', (req, res) => {
    const { token } = req.query;
    if (!token) {
      return res.status(400).json({ success: false, message: 'No token in query string.' });
    }
    return res.status(200).json({
      success: true,
      message: 'Google OAuth succeeded. Copy the token below.',
      token,
      usage: 'In Thunder Client: Auth tab → Bearer → paste the token above',
    });
  });
}

// ─── API ROUTES ───────────────────────────────────────────────────────────────
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/orgs', orgRoutes);
app.use('/api/v1/projects', projectRoutes);
app.use('/api/v1/tasks', taskRoutes);

// ─── 404 HANDLER ──────────────────────────────────────────────────────────────
app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: `Route '${req.method} ${req.originalUrl}' does not exist on this server.`,
  });
});

// ─── GLOBAL ERROR HANDLER (must be last) ──────────────────────────────────────
app.use(errorHandler);

// ─── HTTP SERVER + SOCKET.IO ──────────────────────────────────────────────────
const server = http.createServer(app);
const PORT = process.env.PORT || 5000;

initSocket(server);

server.listen(PORT, () => {
  console.log(`\n🚀 DevSync API Server is running`);
  console.log(`   Mode         : ${process.env.NODE_ENV}`);
  console.log(`   Port         : ${PORT}`);
  console.log(`   Health check : http://localhost:${PORT}/api/v1/health`);
  console.log(`   Press Ctrl+C to stop\n`);
});

// ─── SAFETY NETS ──────────────────────────────────────────────────────────────
process.on('unhandledRejection', (reason) => {
  console.error('❌ Unhandled Promise Rejection:', reason);
  server.close(() => process.exit(1));
});

process.on('SIGTERM', () => {
  console.log('📴 SIGTERM received. Shutting down gracefully...');
  server.close(() => process.exit(0));
});

module.exports = { app, server };