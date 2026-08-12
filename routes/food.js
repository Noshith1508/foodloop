// routes/food.js
const express = require('express');
const QRCode = require('qrcode');
const { customAlphabet } = require('nanoid');
const { readDB, writeDB, nextId } = require('../db');
const { matchNGOsForFood, computeUrgency } = require('../matching');

const router = express.Router();
const genCode = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 6); // no ambiguous chars

function enrich(post) {
  return { ...post, urgency: computeUrgency(post.availableUntil) };
}

// Donor posts surplus food. Immediately computes + returns suggested matches.
router.post('/', (req, res) => {
  const { donorId, foodName, quantity, foodType, prepTime, pickupLocation, lat, lng, availableUntil } = req.body;

  if (!donorId || !foodName || !quantity || !pickupLocation || !availableUntil) {
    return res.status(400).json({ error: 'donorId, foodName, quantity, pickupLocation and availableUntil are required.' });
  }

  const db = readDB();
  const donor = db.users.find((u) => u.id === Number(donorId));
  if (!donor) return res.status(404).json({ error: 'Donor not found.' });

  const post = {
    id: nextId(db, 'foodPosts'),
    donorId: Number(donorId),
    foodName,
    quantity: Number(quantity),
    foodType: foodType || 'general',
    prepTime: prepTime || null,
    pickupLocation,
    lat: lat !== undefined && lat !== null && lat !== '' ? Number(lat) : donor.lat,
    lng: lng !== undefined && lng !== null && lng !== '' ? Number(lng) : donor.lng,
    availableUntil,
    status: 'posted', // posted -> accepted -> assigned -> completed -> expired
    ngoId: null,
    volunteerId: null,
    pickupCode: null,
    qrDataUrl: null,
    createdAt: new Date().toISOString(),
    completedAt: null
  };

  db.foodPosts.push(post);
  writeDB(db);

  const matches = matchNGOsForFood(post, db.users);
  res.status(201).json({ post: enrich(post), matches: matches.slice(0, 5) });
});

// Recompute matches for an existing post (e.g. NGO dashboard "why this rank" view).
router.get('/:id/matches', (req, res) => {
  const db = readDB();
  const post = db.foodPosts.find((p) => p.id === Number(req.params.id));
  if (!post) return res.status(404).json({ error: 'Food post not found.' });
  const matches = matchNGOsForFood(post, db.users);
  res.json(matches);
});

// List posts available for NGOs to browse — sorted by match score if ngoId given,
// else by urgency.
router.get('/', (req, res) => {
  const { status, donorId, ngoId, volunteerId, forNgo } = req.query;
  const db = readDB();
  let posts = db.foodPosts;

  if (status) posts = posts.filter((p) => p.status === status);
  if (donorId) posts = posts.filter((p) => p.donorId === Number(donorId));
  if (ngoId) posts = posts.filter((p) => p.ngoId === Number(ngoId));
  if (volunteerId) posts = posts.filter((p) => p.volunteerId === Number(volunteerId));

  let result = posts.map(enrich);

  if (forNgo) {
    const ngo = db.users.find((u) => u.id === Number(forNgo));
    if (ngo) {
      result = result.map((p) => {
        const m = matchNGOsForFood(p, [ngo])[0];
        return { ...p, matchScore: m ? m.score : null, distanceKm: m ? m.distanceKm : null };
      });
      result.sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));
    }
  } else {
    // Default sort: most urgent first.
    result.sort((a, b) => b.urgency.score - a.urgency.score);
  }

  res.json(result);
});

// NGO accepts a donation -> generates pickup code + QR.
router.post('/:id/accept', async (req, res) => {
  const { ngoId } = req.body;
  if (!ngoId) return res.status(400).json({ error: 'ngoId is required.' });

  const db = readDB();
  const post = db.foodPosts.find((p) => p.id === Number(req.params.id));
  if (!post) return res.status(404).json({ error: 'Food post not found.' });
  if (post.status !== 'posted') return res.status(409).json({ error: `Post already ${post.status}.` });

  const ngo = db.users.find((u) => u.id === Number(ngoId) && u.role === 'ngo');
  if (!ngo) return res.status(404).json({ error: 'NGO not found.' });

  post.status = 'accepted';
  post.ngoId = Number(ngoId);
  post.pickupCode = genCode();

  const qrPayload = JSON.stringify({ foodPostId: post.id, code: post.pickupCode });
  post.qrDataUrl = await QRCode.toDataURL(qrPayload);

  writeDB(db);
  res.json(enrich(post));
});

// NGO rejects — sends it back to the pool (stays 'posted', but we log rejection
// implicitly by leaving ngoId null; a real system would track a rejectedBy list).
router.post('/:id/reject', (req, res) => {
  const db = readDB();
  const post = db.foodPosts.find((p) => p.id === Number(req.params.id));
  if (!post) return res.status(404).json({ error: 'Food post not found.' });
  res.json({ ok: true, message: 'Passed on this donation.' });
});

// NGO assigns a volunteer for pickup.
router.post('/:id/assign-volunteer', (req, res) => {
  const { volunteerId } = req.body;
  const db = readDB();
  const post = db.foodPosts.find((p) => p.id === Number(req.params.id));
  if (!post) return res.status(404).json({ error: 'Food post not found.' });
  if (post.status !== 'accepted') return res.status(409).json({ error: 'Post must be accepted before assigning a volunteer.' });

  const volunteer = db.users.find((u) => u.id === Number(volunteerId) && u.role === 'volunteer');
  if (!volunteer) return res.status(404).json({ error: 'Volunteer not found.' });

  post.volunteerId = Number(volunteerId);
  post.status = 'assigned';
  writeDB(db);
  res.json(enrich(post));
});

// Verify pickup using the code shown in the donor's QR (simulates a QR scan —
// the volunteer/NGO app would decode the QR and auto-fill this code).
router.post('/:id/verify-pickup', (req, res) => {
  const { code } = req.body;
  const db = readDB();
  const post = db.foodPosts.find((p) => p.id === Number(req.params.id));
  if (!post) return res.status(404).json({ error: 'Food post not found.' });
  if (!post.pickupCode) return res.status(409).json({ error: 'No pickup code generated for this post yet.' });
  if (String(code).trim().toUpperCase() !== post.pickupCode) {
    return res.status(400).json({ error: 'Pickup code does not match.' });
  }

  post.status = 'completed';
  post.completedAt = new Date().toISOString();
  writeDB(db);
  res.json(enrich(post));
});

router.get('/:id', (req, res) => {
  const db = readDB();
  const post = db.foodPosts.find((p) => p.id === Number(req.params.id));
  if (!post) return res.status(404).json({ error: 'Food post not found.' });
  res.json(enrich(post));
});

module.exports = router;
