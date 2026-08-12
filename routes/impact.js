// routes/impact.js
const express = require('express');
const { readDB } = require('../db');

const router = express.Router();

// Methodology (clearly labelled as estimates on the dashboard, not asserted
// as measured fact):
//   - Avg meal weight: 0.4 kg  (typical single-serve meal portion)
//   - CO2e avoided per kg of food rescued: 2.5 kg CO2e/kg
//     (commonly cited order-of-magnitude figure for food-waste emissions
//     avoided when surplus food is redistributed instead of landfilled)
const AVG_MEAL_KG = 0.4;
const CO2E_PER_KG = 2.5;

router.get('/', (req, res) => {
  const db = readDB();
  const completed = db.foodPosts.filter((p) => p.status === 'completed');

  const mealsRescued = completed.reduce((sum, p) => sum + (Number(p.quantity) || 0), 0);
  const successfulPickups = completed.length;
  const activeDonors = new Set(db.foodPosts.map((p) => p.donorId)).size;
  const ngoPartners = new Set(completed.map((p) => p.ngoId).filter(Boolean)).size;
  const kgDiverted = Math.round(mealsRescued * AVG_MEAL_KG * 10) / 10;
  const co2AvoidedKg = Math.round(kgDiverted * CO2E_PER_KG * 10) / 10;

  const pending = db.foodPosts.filter((p) => !['completed'].includes(p.status)).length;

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
});

module.exports = router;
