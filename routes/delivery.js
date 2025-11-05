const express = require("express");
const db = require("../db/connection");
const router = express.Router();

// Get deliveries
router.get("/", async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT d.*, dr.Model AS DroneModel, o.TotalAmount
      FROM Delivery d
      LEFT JOIN Drone dr ON d.DroneID = dr.DroneID
      LEFT JOIN Orders o ON d.OrderID = o.OrderID
      ORDER BY d.StartTime DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: "Database error" });
  }
});

// Assign drone to order
router.post("/assign", async (req, res) => {
  const { orderID } = req.body;
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [available] = await conn.query(`SELECT DroneID FROM Drone WHERE Status = 'Available' LIMIT 1`);
    if (!available.length) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "No available drones" });
    }
    const droneID = available[0].DroneID;

    await conn.query(
      `INSERT INTO Delivery (StartTime, Status, OrderID, DroneID) VALUES (NOW(), 'In Transit', ?, ?)`,
      [orderID, droneID]
    );
    await conn.query(`UPDATE Drone SET Status = 'In Use' WHERE DroneID = ?`, [droneID]);
    await conn.commit();
    res.json({ success: true, droneID });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ message: "Could not assign drone", error: err.message });
  } finally {
    conn.release();
  }
});

module.exports = router;
