// server.js — local dev entry point. Run with `npm start`.
const app = require('./app');

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`\nFoodLoop server running:  http://localhost:${PORT}\n`);
});
