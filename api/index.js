// api/index.js — Vercel serverless entry point.
// Vercel treats any file under /api as a serverless function; exporting
// the Express app directly works because Express apps are callable as
// (req, res), matching Node's request-handler signature.
module.exports = require('../app');
