// In file: routes/customer.js
const express = require('express');
const router = express.Router();
const dbp = require('../db/connection'); // Use the promise pool

// NOTE: You'll want to replace this with a real login
router.post("/login", (req, res) => {
  const { username, password } = req.body;
  if (username && password) {
    res.json({ success: true, message: "Login successful", user: { username } });
  } else {
    res.status(401).json({ success: false, message: "Username and password are required" });
  }
});

// GET all customers (replaces /customers)
router.get('/', async (req, res) => {
  try {
    const [rows] = await dbp.query('SELECT * FROM Customer');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET delivery locations for one customer
router.get("/:customerId/locations", async (req, res) => {
  try {
    const [rows] = await dbp.query(
      `SELECT dl.*, CONCAT(dl.BuildingName, ' - ', dl.FloorNumber, ' floor') as DisplayName 
       FROM DeliveryLocation dl
       WHERE dl.CustomerID = ?`,
      [req.params.customerId]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;