// app.js
// The Express app itself — shared between local dev (server.js) and the
// Vercel serverless entry point (api/index.js). Keeping this separate
// means both environments run the exact same routes and middleware.

const express = require('express');
const cors = require('cors');
const path = require('path');
const { ensureDB } = require('./db');

const authRoutes = require('./routes/auth');
const foodRoutes = require('./routes/food');
const impactRoutes = require('./routes/impact');

ensureDB();

const app = express();

app.use(cors());
app.use(express.json());
// Serving /public here is harmless on Vercel (unused, since Vercel serves
// it as static output directly) and is what makes `npm start` work locally.
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', authRoutes);
app.use('/api/food', foodRoutes);
app.use('/api/impact', impactRoutes);

app.get('/api/health', (req, res) => res.json({ ok: true }));

module.exports = app;
