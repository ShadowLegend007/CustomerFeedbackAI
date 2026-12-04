// server/server.js - Express backend for NeuraGlance
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { closeBrowser } = require('./utils/browser');
const { startKeepAlive } = require('./utils/keepAlive');
const apiRoutes = require('./routes/apiRoutes');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());

// API routes
app.use('/api', apiRoutes);

// Static assets from React client build
const clientDistPath = path.resolve(__dirname, '../client/dist');
if (fs.existsSync(clientDistPath)) {
  console.log(`Serving static files from ${clientDistPath}`);
  app.use(express.static(clientDistPath));
}

// SPA fallback for all non-API GET requests
app.use((req, res, next) => {
  if (req.method !== 'GET') {
    return next();
  }
  if (req.path.startsWith('/api')) {
    return next();
  }

  const clientDistIndex = path.join(clientDistPath, 'index.html');
  if (fs.existsSync(clientDistIndex)) {
    return res.sendFile(clientDistIndex);
  }
  if (req.path === '/') {
    return res.status(200).json({ status: 'ok', service: 'NeuraGlance API', health: '/api/health' });
  }
  next();
});

// Defensive API error handler so unhandled route errors keep CORS + JSON shape
app.use((err, req, res, next) => {
  console.error('Express route error:', err?.message || err);
  if (res.headersSent) return next(err);
  if (req.path.startsWith('/api')) {
    return res.status(err?.status || 500).json({
      message: err?.message || 'Internal server error',
    });
  }
  next(err);
});

let keepAliveTask = null;

async function shutdown() {
  if (keepAliveTask) {
    keepAliveTask.destroy();
    keepAliveTask = null;
  }
  await closeBrowser();
  process.exit();
}

// Close scheduled tasks & Puppeteer browser on process shutdown
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Promise Rejection:', reason?.message || reason);
});

const PORT = process.env.PORT || 5000;

// Start HTTP server immediately so /api/health and proxy connections never fail
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log('======================================');
  console.log('Starting NeuraGlance Server');
  console.log('======================================');
  console.log(`Server running on port ${PORT}`);
  console.log(`Application available at http://localhost:${PORT}`);
  console.log('\nAI & Analysis capabilities:');
  console.log('✓ On-Device NLP Engine (Natural + AFINN Lexicon)');
  console.log('------------------------------------------------');

  keepAliveTask = startKeepAlive();
});

module.exports = app;


