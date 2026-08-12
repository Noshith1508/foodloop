// matching.js
// Smart matching + urgency scoring — the "intelligent" core of FoodLoop.

// ---- Distance -------------------------------------------------------
function haversineKm(lat1, lng1, lat2, lng2) {
  if ([lat1, lng1, lat2, lng2].some((v) => v === undefined || v === null)) return null;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// ---- Urgency (per food post) ----------------------------------------
// Returns level + a 0-100 urgency score used both for sorting the donor's
// post and as one input into the NGO match score.
function computeUrgency(availableUntilISO) {
  const now = Date.now();
  const until = new Date(availableUntilISO).getTime();
  const minutesRemaining = Math.round((until - now) / 60000);

  let level = 'normal';
  if (minutesRemaining <= 30) level = 'critical';
  else if (minutesRemaining <= 90) level = 'high';

  // Score: less time remaining => higher urgency score.
  // Clamp to a 3-hour (180 min) window for normalization.
  const clamped = Math.max(0, Math.min(180, minutesRemaining));
  const score = Math.round(100 - (clamped / 180) * 100);

  return { level, minutesRemaining, score: Math.max(0, Math.min(100, score)) };
}

// ---- Match score (per NGO, for a given food post) --------------------
// Weights (as designed): 30% distance, 25% time urgency, 20% NGO capacity,
// 15% food compatibility, 10% pickup availability.
function computeMatchScore(foodPost, ngo) {
  const weights = {
    distance: 0.30,
    urgency: 0.25,
    capacity: 0.20,
    compatibility: 0.15,
    availability: 0.10
  };

  // Distance score (0-100). Beyond 15km treated as 0 — out of practical range.
  const distanceKm = haversineKm(foodPost.lat, foodPost.lng, ngo.lat, ngo.lng);
  const MAX_KM = 15;
  const distanceScore =
    distanceKm === null ? 40 : Math.max(0, Math.round(100 - (Math.min(distanceKm, MAX_KM) / MAX_KM) * 100));

  // Urgency score (0-100) — same for every NGO, but included per weighting design.
  const urgency = computeUrgency(foodPost.availableUntil);

  // Capacity score: how well NGO's stated capacity (meals it can typically handle)
  // fits the quantity being offered. Best when capacity is close to (or above) quantity.
  const capacity = Number(ngo.capacity) || 0;
  const quantity = Number(foodPost.quantity) || 0;
  let capacityScore;
  if (capacity <= 0) capacityScore = 30;
  else if (capacity >= quantity) capacityScore = 100;
  else capacityScore = Math.max(0, Math.round((capacity / quantity) * 100));

  // Food compatibility: does the NGO accept this food type? NGOs store a
  // comma-separated list of accepted types, or "all".
  const acceptedTypes = (ngo.foodTypes || 'all')
    .toLowerCase()
    .split(',')
    .map((s) => s.trim());
  const compatibilityScore =
    acceptedTypes.includes('all') || acceptedTypes.includes((foodPost.foodType || '').toLowerCase())
      ? 100
      : 25;

  // Pickup availability: NGO's own toggle for "currently accepting pickups".
  const availabilityScore = ngo.available === false ? 0 : 100;

  const score = Math.round(
    distanceScore * weights.distance +
      urgency.score * weights.urgency +
      capacityScore * weights.capacity +
      compatibilityScore * weights.compatibility +
      availabilityScore * weights.availability
  );

  return {
    ngoId: ngo.id,
    ngoName: ngo.name,
    score,
    distanceKm: distanceKm === null ? null : Math.round(distanceKm * 10) / 10,
    breakdown: {
      distanceScore,
      urgencyScore: urgency.score,
      capacityScore,
      compatibilityScore,
      availabilityScore
    }
  };
}

function matchNGOsForFood(foodPost, ngos) {
  return ngos
    .filter((n) => n.role === 'ngo')
    .map((ngo) => computeMatchScore(foodPost, ngo))
    .sort((a, b) => b.score - a.score);
}

module.exports = { haversineKm, computeUrgency, computeMatchScore, matchNGOsForFood };
