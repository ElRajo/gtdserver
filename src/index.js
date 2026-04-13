const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const config = require('./config');
const authenticate = require('./middleware/auth');
const errorHandler = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth');
const inboxRoutes = require('./routes/inbox');
const projectRoutes = require('./routes/projects');
const actionRoutes = require('./routes/actions');
const contextRoutes = require('./routes/contexts');
const referenceDocRoutes = require('./routes/referenceDocs');
const suggestionRoutes = require('./routes/suggestions');

const app = express();

// ── Global middleware ────────────────────────────────────────────────
app.use(helmet());
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());

// ── Public routes ────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);

// ── Health check ─────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

// ── Protected routes ─────────────────────────────────────────────────
app.use('/api/inbox', authenticate, inboxRoutes);
app.use('/api/projects', authenticate, projectRoutes);
app.use('/api/actions', authenticate, actionRoutes);
app.use('/api/contexts', authenticate, contextRoutes);
app.use('/api/projects', authenticate, referenceDocRoutes);
app.use('/api/projects', authenticate, suggestionRoutes);

// ── Error handling ───────────────────────────────────────────────────
app.use(errorHandler);

// ── Start ────────────────────────────────────────────────────────────
app.listen(config.port, () => {
  console.log(`GTD server listening on port ${config.port} (${config.nodeEnv})`);  
});

module.exports = app;
