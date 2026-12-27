const express = require('express');
const QRCode = require('qrcode');
const { customAlphabet } = require('nanoid');
const { readDB, mutateDB, nextId } = require('../db');
const { matchNGOsForFood, computeUrgency } = require('../matching');
const asyncRoute = require('./asyncRoute');

const router = express.Router();
const genCode = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 6);

function enrich(post) {
  return { ...post, urgency: computeUrgency(post.availableUntil) };
}

router.post('/', asyncRoute(async (req, res) => {
  const { donorId, foodName, quantity, foodType, prepTime, pickupLocation, lat, lng, availableUntil } = req.body;

  if (!donorId || !foodName || !quantity || !pickupLocation || !availableUntil) {
    return res.status(400).json({ error: 'donorId, foodName, quantity, pickupLocation and availableUntil are required.' });
  }

  const result = await mutateDB((db) => {
    const donor = db.users.find((user) => user.id === Number(donorId));
    if (!donor) return { error: 'Donor not found.', status: 404 };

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
      status: 'posted',
      ngoId: null,
      volunteerId: null,
      pickupCode: null,
      qrDataUrl: null,
      createdAt: new Date().toISOString(),
      completedAt: null
    };

    db.foodPosts.push(post);
    return { post, users: db.users };
  });

  if (result.error) return res.status(result.status).json({ error: result.error });
  const matches = matchNGOsForFood(result.post, result.users);
  res.status(201).json({ post: enrich(result.post), matches: matches.slice(0, 5) });
}));

router.get('/:id/matches', asyncRoute(async (req, res) => {
  const db = await readDB();
  const post = db.foodPosts.find((item) => item.id === Number(req.params.id));
  if (!post) return res.status(404).json({ error: 'Food post not found.' });
  res.json(matchNGOsForFood(post, db.users));
}));

router.get('/', asyncRoute(async (req, res) => {
  const { status, donorId, ngoId, volunteerId, forNgo } = req.query;
  const db = await readDB();
  let posts = db.foodPosts;

  if (status) posts = posts.filter((post) => post.status === status);
  if (donorId) posts = posts.filter((post) => post.donorId === Number(donorId));
  if (ngoId) posts = posts.filter((post) => post.ngoId === Number(ngoId));
  if (volunteerId) posts = posts.filter((post) => post.volunteerId === Number(volunteerId));

  let result = posts.map(enrich);

  if (forNgo) {
    const ngo = db.users.find((user) => user.id === Number(forNgo));
    if (ngo) {
      result = result.map((post) => {
        const match = matchNGOsForFood(post, [ngo])[0];
        return {
          ...post,
          matchScore: match ? match.score : null,
          distanceKm: match ? match.distanceKm : null
        };
      });
      result.sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));
    }
  } else {
    result.sort((a, b) => b.urgency.score - a.urgency.score);
  }

  res.json(result);
}));

router.post('/:id/accept', asyncRoute(async (req, res) => {
  const { ngoId } = req.body;
  if (!ngoId) return res.status(400).json({ error: 'ngoId is required.' });

  const result = await mutateDB(async (db) => {
    const post = db.foodPosts.find((item) => item.id === Number(req.params.id));
    if (!post) return { error: 'Food post not found.', status: 404 };
    if (post.status !== 'posted') return { error: `Post already ${post.status}.`, status: 409 };

    const ngo = db.users.find((user) => user.id === Number(ngoId) && user.role === 'ngo');
    if (!ngo) return { error: 'NGO not found.', status: 404 };

    post.status = 'accepted';
    post.ngoId = Number(ngoId);
    post.pickupCode = genCode();
    const qrPayload = JSON.stringify({ foodPostId: post.id, code: post.pickupCode });
    post.qrDataUrl = await QRCode.toDataURL(qrPayload);
    return { post };
  });

  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(enrich(result.post));
}));

router.post('/:id/reject', asyncRoute(async (req, res) => {
  const db = await readDB();
  const post = db.foodPosts.find((item) => item.id === Number(req.params.id));
  if (!post) return res.status(404).json({ error: 'Food post not found.' });
  res.json({ ok: true, message: 'Passed on this donation.' });
}));

router.post('/:id/assign-volunteer', asyncRoute(async (req, res) => {
  const { volunteerId } = req.body;
  const result = await mutateDB((db) => {
    const post = db.foodPosts.find((item) => item.id === Number(req.params.id));
    if (!post) return { error: 'Food post not found.', status: 404 };
    if (post.status !== 'accepted') {
      return { error: 'Post must be accepted before assigning a volunteer.', status: 409 };
    }

    const volunteer = db.users.find(
      (user) => user.id === Number(volunteerId) && user.role === 'volunteer'
    );
    if (!volunteer) return { error: 'Volunteer not found.', status: 404 };

    post.volunteerId = Number(volunteerId);
    post.status = 'assigned';
    return { post };
  });

  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(enrich(result.post));
}));

router.post('/:id/verify-pickup', asyncRoute(async (req, res) => {
  const { code } = req.body;
  const result = await mutateDB((db) => {
    const post = db.foodPosts.find((item) => item.id === Number(req.params.id));
    if (!post) return { error: 'Food post not found.', status: 404 };
    if (!post.pickupCode) {
      return { error: 'No pickup code generated for this post yet.', status: 409 };
    }
    if (String(code).trim().toUpperCase() !== post.pickupCode) {
      return { error: 'Pickup code does not match.', status: 400 };
    }

    post.status = 'completed';
    post.completedAt = new Date().toISOString();
    return { post };
  });

  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(enrich(result.post));
}));

router.get('/:id', asyncRoute(async (req, res) => {
  const db = await readDB();
  const post = db.foodPosts.find((item) => item.id === Number(req.params.id));
  if (!post) return res.status(404).json({ error: 'Food post not found.' });
  res.json(enrich(post));
}));

module.exports = router;
