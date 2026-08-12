// routes/auth.js
const express = require('express');
const bcrypt = require('bcryptjs');
const { readDB, writeDB, nextId } = require('../db');

const router = express.Router();

function sanitize(user) {
  const { passwordHash, ...safe } = user;
  return safe;
}

// Register a donor, NGO, or volunteer.
router.post('/register', (req, res) => {
  const { role, name, email, password, phone, address, lat, lng, capacity, foodTypes } = req.body;

  if (!role || !name || !email || !password) {
    return res.status(400).json({ error: 'role, name, email and password are required.' });
  }
  if (!['donor', 'ngo', 'volunteer', 'admin'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role.' });
  }

  const db = readDB();
  const exists = db.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  if (exists) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const passwordHash = bcrypt.hashSync(password, 8);
  const user = {
    id: nextId(db, 'users'),
    role,
    name,
    email,
    passwordHash,
    phone: phone || '',
    address: address || '',
    lat: lat !== undefined ? Number(lat) : null,
    lng: lng !== undefined ? Number(lng) : null,
    capacity: role === 'ngo' ? Number(capacity) || 0 : undefined,
    foodTypes: role === 'ngo' ? (foodTypes || 'all') : undefined,
    available: true,
    createdAt: new Date().toISOString()
  };

  db.users.push(user);
  writeDB(db);
  res.status(201).json(sanitize(user));
});

// Login. NOTE: simplified for hackathon demo — returns the user object
// directly instead of issuing a signed session/JWT. The frontend stores
// this in localStorage and sends the user id with each request.
// Do not use this auth approach in a production deployment.
router.post('/login', (req, res) => {
  const { email, password } = req.body;
  const db = readDB();
  const user = db.users.find((u) => u.email.toLowerCase() === (email || '').toLowerCase());
  if (!user || !bcrypt.compareSync(password || '', user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  res.json(sanitize(user));
});

// List users by role (used to populate NGO/volunteer pickers).
router.get('/', (req, res) => {
  const { role } = req.query;
  const db = readDB();
  let users = db.users;
  if (role) users = users.filter((u) => u.role === role);
  res.json(users.map(sanitize));
});

module.exports = router;
