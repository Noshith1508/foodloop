const express = require('express');
const { readDB } = require('../db');
const asyncRoute = require('./asyncRoute');

const router = express.Router();

const AVG_MEAL_KG = 0.4;
const CO2E_PER_KG = 2.5;

router.get('/', asyncRoute(async (req, res) => {
  const db = await readDB();
  const completed = db.foodPosts.filter((post) => post.status === 'completed');

  const mealsRescued = completed.reduce((sum, post) => sum + (Number(post.quantity) || 0), 0);
  const successfulPickups = completed.length;
  const activeDonors = new Set(db.foodPosts.map((post) => post.donorId)).size;
  const ngoPartners = new Set(completed.map((post) => post.ngoId).filter(Boolean)).size;
  const kgDiverted = Math.round(mealsRescued * AVG_MEAL_KG * 10) / 10;
  const co2AvoidedKg = Math.round(kgDiverted * CO2E_PER_KG * 10) / 10;
  const pending = db.foodPosts.filter((post) => post.status !== 'completed').length;

  res.json({
    mealsRescued,
    successfulPickups,
    activeDonors,
    ngoPartners,
    kgDiverted,
    co2AvoidedKg,
    pendingDonations: pending,
    methodology: {
      avgMealKg: AVG_MEAL_KG,
      co2ePerKg: CO2E_PER_KG,
      note: 'kgDiverted and co2AvoidedKg are estimates based on average meal weight and typical food-waste emissions factors, not direct measurements.'
    }
  });
}));

module.exports = router;
