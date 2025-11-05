// In file: routes/drone.js
const express = require('express');
const router = express.Router();
const dbp = require('../db/connection');

// GET all drones (replaces /api/drones and /api/dashboard/drones)
router.get('/', async (req, res) => {
  try {
    const [rows] = await dbp.query('SELECT * FROM Drone ORDER BY DroneID DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST a new drone (consolidates duplicate routes)
router.post('/', async (req, res) => {
  try {
    const { model, capacity, range, maxHeight, Status } = req.body;
    const [result] = await dbp.query(
      `INSERT INTO Drone (Model, Capacity, MaxHeight, MaxRange, Status)
       VALUES (?, ?, ?, ?, ?)`,
      [model || null, capacity || null, maxHeight || null, range || null, Status || 'Available']
    );
    const [rows] = await dbp.query('SELECT * FROM Drone WHERE DroneID = ?', [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST to assign a drone (replaces /api/assignDrone)
router.post('/assign', async (req, res) => {
  const { orderID } = req.body;
  if (!orderID) return res.status(400).json({ message: 'orderID required' });

  let conn;
  try {
    conn = await dbp.getConnection();
    await conn.beginTransaction();

    // Find best available drone
    const [avail] = await conn.query(`SELECT DroneID FROM Drone WHERE Status = 'Available' ORDER BY MaxRange DESC LIMIT 1`);
    if (!avail.length) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'No available drones' });
    }
    const droneID = avail[0].DroneID;

    // Assign it
    await conn.query(`INSERT INTO Delivery (StartTime, Status, OrderID, DroneID) VALUES (NOW(), 'In Transit', ?, ?)`, [orderID, droneID]);
    await conn.query(`UPDATE Drone SET Status = 'In Use' WHERE DroneID = ?`, [droneID]);
    await conn.query(`UPDATE Orders SET Status = 'Assigned' WHERE OrderID = ?`, [orderID]);

    await conn.commit();
    res.json({ success: true, message: 'Drone assigned', droneID });
  } catch (err) {
    if (conn) await conn.rollback();
    res.status(500).json({ message: 'Assign failed', error: err.message });
  } finally {
    if (conn) conn.release();
  }
});

// POST to complete a delivery (replaces /api/completeDelivery)
router.post('/complete', async (req, res) => {
  const { deliveryID } = req.body;
  if (!deliveryID) return res.status(400).json({ message: 'deliveryID required' });

  let conn;
  try {
    conn = await dbp.getConnection();
    await conn.beginTransaction();

    const [rows] = await conn.query(`SELECT DroneID, OrderID FROM Delivery WHERE DeliveryID = ?`, [deliveryID]);
    if (!rows.length) {
      await conn.rollback();
      return res.status(404).json({ message: "Delivery not found" });
    }
    const { DroneID: droneID, OrderID: orderID } = rows[0];

    // Complete all related records
    await conn.query(`UPDATE Delivery SET Status = 'Completed', EndTime = NOW() WHERE DeliveryID = ?`, [deliveryID]);
    if (droneID) await conn.query(`UPDATE Drone SET Status = 'Available' WHERE DroneID = ?`, [droneID]);
    if (orderID) await conn.query(`UPDATE Orders SET Status = 'Completed' WHERE OrderID = ?`, [orderID]);

    await conn.commit();
    res.json({ success: true, message: 'Delivery completed' });
  } catch (err) {
    if (conn) await conn.rollback();
    res.status(500).json({ message: 'Could not complete delivery', error: err.message });
  } finally {
    if (conn) conn.release();
  }
});

module.exports = router;