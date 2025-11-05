// In file: routes/restaurant.js
const express = require('express');
const router = express.Router();
const dbp = require('../db/connection');

// GET all restaurants (replaces /restaurants and /api/restaurants)
router.get('/', async (req, res) => {
  try {
    const [rows] = await dbp.query('SELECT * FROM Restaurant');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET menu for one restaurant (replaces /menu/:id and /api/menuItems/:id)
router.get("/:restaurantId/menu", async (req, res) => {
  try {
    const [rows] = await dbp.query(
      `SELECT m.*, r.Name as RestaurantName 
       FROM MenuItem m
       JOIN Restaurant r ON m.RestaurantID = r.RestaurantID
       WHERE m.RestaurantID = ?`,
      [req.params.restaurantId]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;