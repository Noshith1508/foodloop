// db.js
// Lightweight file-based JSON database. No native compilation needed —
// this keeps `npm install` fast and reliable on any machine (important
// for a hackathon demo where you can't risk a broken build tool chain).
// Swap this out for a real database (Postgres/Mongo) post-hackathon.
//
// NOTE on Vercel: serverless functions have a read-only filesystem except
// for /tmp, and /tmp is NOT guaranteed to persist between invocations or
// across different function instances. When VERCEL is set, we write there
// so the app doesn't crash — but treat any Vercel-hosted demo as "good for
// showing the link works," not as reliable multi-user persistent storage.
// For a real live demo, use a host with a real persistent process (e.g.
// Render) or swap this file for a real hosted database.

const fs = require('fs');
const path = require('path');

const DB_FILE = process.env.VERCEL
  ? '/tmp/foodloop-db.json'
  : path.join(__dirname, 'data', 'db.json');

const DEFAULT_DATA = {
  users: [],       // {id, role, name, email, passwordHash, phone, address, lat, lng, capacity, foodTypes}
  foodPosts: [],    // {id, donorId, foodName, quantity, foodType, prepTime, pickupLocation, lat, lng, availableUntil, status, ngoId, volunteerId, pickupCode, createdAt}
  nextIds: { users: 1, foodPosts: 1 }
};

function ensureDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DATA, null, 2));
  }
}

function readDB() {
  ensureDB();
  const raw = fs.readFileSync(DB_FILE, 'utf-8');
  return JSON.parse(raw);
}

function writeDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

function nextId(data, collection) {
  const id = data.nextIds[collection]++;
  return id;
}

module.exports = { readDB, writeDB, nextId, ensureDB };
