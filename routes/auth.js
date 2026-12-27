const express = require('express');
const bcrypt = require('bcryptjs');
const { readDB, mutateDB, nextId } = require('../db');
const asyncRoute = require('./asyncRoute');

const router = express.Router();

function sanitize(user) {
  const { passwordHash, ...safe } = user;
  return safe;
}

router.post('/register', asyncRoute(async (req, res) => {
  const { role, name, email, password, phone, address, lat, lng, capacity, foodTypes } = req.body;

  if (!role || !name || !email || !password) {
    return res.status(400).json({ error: 'role, name, email and password are required.' });
  }
  if (!['donor', 'ngo', 'volunteer', 'admin'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role.' });
  }

  const passwordHash = bcrypt.hashSync(password, 8);
  const result = await mutateDB((db) => {
    const exists = db.users.find((user) => user.email.toLowerCase() === email.toLowerCase());
    if (exists) return { conflict: true };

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
    return { user };
  });

  if (result.conflict) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }
  res.status(201).json(sanitize(result.user));
}));

router.post('/login', asyncRoute(async (req, res) => {
  const { email, password } = req.body;
  const db = await readDB();
  const user = db.users.find((item) => item.email.toLowerCase() === (email || '').toLowerCase());
  if (!user || !bcrypt.compareSync(password || '', user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  res.json(sanitize(user));
}));

router.get('/', asyncRoute(async (req, res) => {
  const { role } = req.query;
  const db = await readDB();
  let users = db.users;
  if (role) users = users.filter((user) => user.role === role);
  res.json(users.map(sanitize));
}));

module.exports = router;
