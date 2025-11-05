// In file: routes/dashboard.js
const express = require('express');
const router = express.Router();
const dbp = require('../db/connection');

// GET stats for the admin dashboard
router.get('/stats', async (req, res) => {
  try {
    const [[orderStats]] = await dbp.query(`
      SELECT 
        COUNT(*) AS totalOrders,
        COALESCE(SUM(TotalAmount),0) AS revenue,
        (SELECT COUNT(*) FROM Delivery WHERE Status = 'In Transit') AS activeDeliveries,
        (SELECT COUNT(*) FROM Drone WHERE Status = 'Available') AS availableDrones
      FROM Orders
    `);

    const [topCustomers] = await dbp.query(`
      SELECT c.Name AS name, COALESCE(SUM(o.TotalAmount),0) AS total
      FROM Orders o
      JOIN Customer c ON o.CustomerID = c.CustomerID
      GROUP BY c.CustomerID
      ORDER BY total DESC
      LIMIT 5
    `);

    res.json({ ...orderStats, topCustomers });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;