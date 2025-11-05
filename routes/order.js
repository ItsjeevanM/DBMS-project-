// In file: routes/order.js
const express = require('express');
const router = express.Router();
const dbp = require('../db/connection');

// GET all orders (consolidates /api/orders, /orders, etc.)
router.get('/', async (req, res) => {
  try {
    const [rows] = await dbp.query(`
      SELECT o.*, c.Name AS CustomerName, r.Name AS RestaurantName, dl.BuildingName, dl.FloorNumber
      FROM Orders o
      LEFT JOIN Customer c ON o.CustomerID = c.CustomerID
      LEFT JOIN Restaurant r ON o.RestaurantID = r.RestaurantID
      LEFT JOIN DeliveryLocation dl ON o.LocationID = dl.LocationID
      ORDER BY o.OrderDate DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST a new order (consolidates all /placeOrder and /api/orders routes)
router.post('/', async (req, res) => {
  const { customerID, restaurantID, items = [], locationID } = req.body;
  const CustomerID = Number(customerID);
  const RestaurantID = Number(restaurantID);
  const mappedItems = (items || []).map(i => ({ itemID: Number(i.itemID || i.ItemID), quantity: Number(i.qty || i.quantity || 1) }));
  
  let conn;
  try {
    conn = await dbp.getConnection();
    await conn.beginTransaction();

    // 1. Calculate Total
    let total = 0;
    if (mappedItems.length) {
      const ids = mappedItems.map(it => it.itemID);
      const placeholders = ids.map(() => '?').join(',');
      const [prices] = await conn.query(`SELECT ItemID, Price FROM MenuItem WHERE ItemID IN (${placeholders})`, ids);
      const priceMap = Object.fromEntries(prices.map(p => [p.ItemID, Number(p.Price)]));
      for (const it of mappedItems) {
        total += (priceMap[it.itemID] || 0) * (Number(it.quantity) || 0);
      }
    }

    // 2. Get or Create Delivery Location
    let LocationID = Number(locationID) || null;
    if (!LocationID) {
      const [locations] = await conn.query(`SELECT LocationID FROM DeliveryLocation WHERE CustomerID = ? LIMIT 1`, [CustomerID]);
      if (locations.length > 0) {
        LocationID = locations[0].LocationID;
      } else {
        const [locResult] = await conn.query(
          `INSERT INTO DeliveryLocation (CustomerID, BuildingName, FloorNumber) VALUES (?, 'Default Location', 1)`, [CustomerID]
        );
        LocationID = locResult.insertId;
      }
    }

    // 3. Insert Order
    const [orderResult] = await conn.query(
      `INSERT INTO Orders (TotalAmount, Status, CustomerID, RestaurantID, LocationID)
       VALUES (?, ?, ?, ?, ?)`,
      [total, 'Confirmed', CustomerID, RestaurantID, LocationID]
    );
    const orderID = orderResult.insertId;

    // 4. Insert Order Details
    if (mappedItems.length) {
      const detailInserts = mappedItems.map(it => [orderID, it.itemID, it.quantity]);
      await conn.query(`INSERT INTO OrderDetails (OrderID, ItemID, Quantity) VALUES ?`, [detailInserts]);
    }

    await conn.commit();
    res.json({ success: true, message: 'Order placed successfully', orderID, totalAmount: total });
  } catch (err) {
    if (conn) await conn.rollback();
    res.status(500).json({ message: 'Could not place order', error: err.message });
  } finally {
    if (conn) conn.release();
  }
});

// GET a single order's details (for confirmation page)
router.get('/:orderId', async (req, res) => {
  try {
    const orderId = req.params.orderId;
    const [orders] = await dbp.query(`
      SELECT o.*, c.Name AS CustomerName, c.Address AS CustomerAddress,
             r.Name AS RestaurantName, r.Location AS RestaurantLocation
      FROM Orders o
      LEFT JOIN Customer c ON o.CustomerID = c.CustomerID
      LEFT JOIN Restaurant r ON o.RestaurantID = r.RestaurantID
      WHERE o.OrderID = ?
    `, [orderId]);

    if (orders.length === 0) return res.status(404).json({ error: 'Order not found' });
    const order = orders[0];

    const [items] = await dbp.query(`
      SELECT od.Quantity, m.Name, m.Price
      FROM OrderDetails od
      JOIN MenuItem m ON od.ItemID = m.ItemID
      WHERE od.OrderID = ?
    `, [orderId]);

    order.items = items;
    res.json(order);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET payment status for an order
router.get('/:orderId/payment', async (req, res) => {
  try {
    const [rows] = await dbp.query(`SELECT * FROM Payment WHERE OrderID = ?`, [req.params.orderId]);
    res.json(rows.length > 0 ? rows[0] : null);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST a payment for an order (replaces /api/processPayment)
router.post('/:orderId/payment', async (req, res) => {
  const orderID = req.params.orderId;
  const { method } = req.body;
  let conn;
  
  try {
    if (!method) return res.status(400).json({ error: 'Payment method is required' });

    conn = await dbp.getConnection();
    await conn.beginTransaction();

    const [orders] = await conn.query(`SELECT TotalAmount FROM Orders WHERE OrderID = ?`, [orderID]);
    if (orders.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Order not found' });
    }
    
    const [existing] = await conn.query(`SELECT PaymentID FROM Payment WHERE OrderID = ?`, [orderID]);
    if (existing.length > 0) {
      await conn.rollback();
      return res.status(400).json({ error: 'Payment already processed' });
    }

    await conn.query(
      `INSERT INTO Payment (OrderID, Amount, Method, Status) VALUES (?, ?, ?, 'Completed')`,
      [orderID, orders[0].TotalAmount, method]
    );
    await conn.query(`UPDATE Orders SET Status = 'Paid' WHERE OrderID = ?`, [orderID]);

    await conn.commit();
    res.json({ success: true, message: 'Payment processed successfully' });
  } catch (err) {
    if (conn) await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    if (conn) conn.release();
  }
});

// GET delivery info for an order
router.get('/:orderId/delivery', async (req, res) => {
  try {
    const [rows] = await dbp.query(`
      SELECT d.*, dr.Model AS DroneModel
      FROM Delivery d
      LEFT JOIN Drone dr ON d.DroneID = dr.DroneID
      WHERE d.OrderID = ?
    `, [req.params.orderId]);
    res.json(rows.length > 0 ? rows[0] : null);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;