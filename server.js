// server.js
const express = require("express");
const cors = require("cors");
const mysql = require("mysql2");
const dotenv = require("dotenv");

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// DEV: debug incoming bodies (remove or comment out in production)
app.use((req, res, next) => {
  if (['POST','PUT','PATCH'].includes(req.method)) {
    console.log('[BODY DEBUG]', req.method, req.path, 'content-type=', req.headers['content-type']);
    console.log(req.body);
  }
  next();
});

// ✅ Connect to MySQL
const db = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASS || "jeeva",
  database: "food_drone",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// add a promise wrapper for async/await usage
const dbp = db.promise();

// verify connectivity once at startup
(async () => {
  try {
    const conn = await dbp.getConnection();
    conn.release();
    console.log("✅ Connected to MySQL database (pool)");
  } catch (err) {
    console.error("❌ MySQL connection failed:", err);
  }
})();

// 🧑‍💼 Admin login route
app.post("/api/admin/login", (req, res) => {
  const { username, password } = req.body;

  // For testing - accept any username/password
  if (username && password) {
    res.json({ 
      success: true, 
      message: "Login successful",
      user: { username }
    });
  } else {
    res.status(401).json({ 
      success: false, 
      message: "Username and password are required" 
    });
  }
});

// ✅ Example: get all restaurants
app.get("/api/restaurants", (req, res) => {
  db.query("SELECT * FROM restaurants", (err, results) => {
    if (err) {
      res.status(500).json({ message: "Database error" });
    } else {
      res.json(results);
    }
  });
});

// --- New API endpoints to allow adding / listing orders, drones, deliveries ---

// Get orders (with customer & restaurant names)
app.get("/api/orders", async (req, res) => {
  try {
    const [rows] = await dbp.query(`
      SELECT o.*, 
             c.Name as CustomerName,
             r.Name as RestaurantName,
             dl.BuildingName,
             dl.FloorNumber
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

app.get("/api/orderDetails/:orderId", async (req, res) => {
  try {
    const [rows] = await dbp.query(`
      SELECT od.*, m.Name, m.Price
      FROM OrderDetails od
      JOIN MenuItem m ON od.ItemID = m.ItemID
      WHERE od.OrderID = ?
    `, [req.params.orderId]);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create order (optional items array -> inserts OrderDetails)
app.post("/api/orders", async (req, res) => {
  // Validate request body exists
  if (!req.body) {
    return res.status(400).json({ message: "Request body is required" });
  }

  // Add defaults and validate required fields
  const body = req.body;
  if (!body.CustomerID || !body.RestaurantID) {
    return res.status(400).json({ message: "CustomerID and RestaurantID are required" });
  }

  const CustomerID = Number(body.CustomerID);
  const RestaurantID = Number(body.RestaurantID);
  const LocationID = body.LocationID || null;
  const items = body.items || [];
  const Status = body.Status || "Confirmed";

  let conn;
  try {
    conn = await dbp.getConnection();
    await conn.beginTransaction();

    // calculate total if items provided
    let total = 0;
    if (items.length) {
      const ids = items.map(i => i.itemID);
      const placeholders = ids.map(() => '?').join(',');
      const [prices] = await conn.query(`SELECT ItemID, Price FROM MenuItem WHERE ItemID IN (${placeholders})`, ids);
      const priceMap = Object.fromEntries(prices.map(p => [p.ItemID, Number(p.Price)]));
      for (const it of items) {
        total += (priceMap[it.itemID] || 0) * (Number(it.quantity) || 0);
      }
    }

    const [orderResult] = await conn.query(
      `INSERT INTO Orders (TotalAmount, Status, CustomerID, RestaurantID, LocationID)
       VALUES (?, ?, ?, ?, ?)`,
      [total, Status, CustomerID, RestaurantID, LocationID]
    );

    const orderID = orderResult.insertId;
    if (items.length) {
      const detailInserts = items.map(it => [orderID, it.itemID, it.quantity]);
      await conn.query(
        `INSERT INTO OrderDetails (OrderID, ItemID, Quantity) VALUES ?`,
        [detailInserts]
      );
    }

    await conn.commit();
    res.json({ success: true, orderID });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error(err);
    res.status(500).json({ message: "Could not create order" });
  } finally {
    if (conn) conn.release();
  }
});

// Get drones
app.get("/api/drones", async (req, res) => {
  try {
    const [rows] = await dbp.query("SELECT * FROM Drone");
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Database error" });
  }
});

// Replace/create safe /api/drones handler (remove duplicates)
app.post('/api/drones', async (req, res) => {
  const body = req.body || {};
  if (Object.keys(body).length === 0) {
    return res.status(400).json({ message: 'Request body is required' });
  }

  const model = body.model || body.Model || 'Generic Drone';
  const capacity = body.capacity || body.Capacity || null;
  const maxHeight = body.maxHeight || body.MaxHeight || null;
  const maxRange = body.maxRange || body.MaxRange || body.range || null;
  const status = body.status || body.Status || 'Available';

  try {
    const [result] = await dbp.query(
      `INSERT INTO Drone (Model, Capacity, MaxHeight, MaxRange, Status)
       VALUES (?, ?, ?, ?, ?)`,
      [model, capacity, maxHeight, maxRange, status]
    );
    const [rows] = await dbp.query('SELECT * FROM Drone WHERE DroneID = ?', [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not create drone', error: err.message });
  }
});

// Get deliveries
app.get("/api/deliveries", async (req, res) => {
  try {
    const [rows] = await dbp.query(
      `SELECT d.*, dr.Model AS DroneModel, o.TotalAmount
       FROM Delivery d
       LEFT JOIN Drone dr ON d.DroneID = dr.DroneID
       LEFT JOIN Orders o ON d.OrderID = o.OrderID
       ORDER BY d.StartTime DESC`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Database error" });
  }
});

// Assign a drone to an order (auto-select available drone)
app.post("/api/assignDrone", async (req, res) => {
  const { orderID } = req.body;
  let conn;
  try {
    conn = await dbp.getConnection();
    await conn.beginTransaction();

    const [avail] = await conn.query(
      `SELECT DroneID FROM Drone WHERE Status = 'Available' ORDER BY MaxRange DESC LIMIT 1`
    );

    if (!avail.length) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: "No available drones" });
    }

    const droneID = avail[0].DroneID;
    await conn.query(
      `INSERT INTO Delivery (StartTime, Status, OrderID, DroneID) VALUES (NOW(), 'In Transit', ?, ?)`,
      [orderID, droneID]
    );
    await conn.query(`UPDATE Drone SET Status = 'In Use' WHERE DroneID = ?`, [droneID]);
    await conn.query(`UPDATE Orders SET Status = 'Assigned' WHERE OrderID = ?`, [orderID]);

    await conn.commit();
    res.json({ success: true, message: "Drone assigned", droneID });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error(err);
    res.status(500).json({ message: "Assign failed", error: err.message });
  } finally {
    if (conn) conn.release();
  }
});

// Complete a delivery: mark delivery completed and free the drone
app.post("/api/completeDelivery", async (req, res) => {
  const { deliveryID } = req.body;
  let conn;
  try {
    conn = await db.promise().getConnection();
    await conn.beginTransaction();

    const [rows] = await conn.query(`SELECT DroneID, OrderID FROM Delivery WHERE DeliveryID = ?`, [deliveryID]);
    if (!rows.length) {
      await conn.rollback();
      return res.status(404).json({ message: "Delivery not found" });
    }
    const { DroneID: droneID, OrderID: orderID } = rows[0];

    await conn.query(`UPDATE Delivery SET Status = 'Completed', EndTime = NOW() WHERE DeliveryID = ?`, [deliveryID]);
    if (droneID) await conn.query(`UPDATE Drone SET Status = 'Available' WHERE DroneID = ?`, [droneID]);
    if (orderID) await conn.query(`UPDATE Orders SET Status = 'Completed' WHERE OrderID = ?`, [orderID]);

    await conn.commit();
    res.json({ success: true, message: "Delivery completed" });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error(err);
    res.status(500).json({ message: "Could not complete delivery", error: err.message });
  } finally {
    if (conn) conn.release();
  }
});

// Add these new API endpoints
app.get("/api/menuItems/:restaurantId", async (req, res) => {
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

app.get("/api/deliveryLocations/:customerId", async (req, res) => {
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

app.post("/api/placeOrder", async (req, res) => {
    const { customerID, locationID, restaurantID, items } = req.body;
    let conn;
    
    try {
    conn = await dbp.getConnection();
        await conn.beginTransaction();

        // Insert order
        const [orderResult] = await conn.query(
            `INSERT INTO Orders (CustomerID, RestaurantID, LocationID, Status) 
             VALUES (?, ?, ?, 'Confirmed')`,
            [customerID, restaurantID, locationID]
        );
        const orderId = orderResult.insertId;

        // Insert order details
        const itemValues = items.map(item => [orderId, item.itemID, item.quantity]);
        await conn.query(
            `INSERT INTO OrderDetails (OrderID, ItemID, Quantity) VALUES ?`,
            [itemValues]
        );

        await conn.commit();
        res.json({ success: true, orderId });
    } catch (err) {
        if (conn) await conn.rollback();
        res.status(500).json({ error: err.message });
    } finally {
        if (conn) conn.release();
    }
});

// Support frontend endpoints that expect non-/api paths

// restaurants used by public/index.html
app.get('/restaurants', async (req, res) => {
  try {
    const [rows] = await dbp.query('SELECT * FROM Restaurant');
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Database error' });
  }
});

// customers used by public/index.html
app.get('/customers', async (req, res) => {
  try {
    const [rows] = await dbp.query('SELECT * FROM Customer');
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Database error' });
  }
});

// menu for a restaurant used by public/index.html
app.get('/menu/:restaurantID', async (req, res) => {
  const id = Number(req.params.restaurantID);
  try {
    const [rows] = await dbp.query('SELECT * FROM MenuItem WHERE RestaurantID = ?', [id]);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Database error' });
  }
});

// support legacy /orders (pages call /orders not /api/orders)
app.get('/orders', async (req, res) => {
  try {
    const [rows] = await dbp.query(
      `SELECT o.OrderID, o.OrderDate, o.TotalAmount, o.Status,
              c.Name AS Customer, r.Name AS Restaurant
       FROM Orders o
       LEFT JOIN Customer c ON o.CustomerID = c.CustomerID
       LEFT JOIN Restaurant r ON o.RestaurantID = r.RestaurantID
       ORDER BY o.OrderDate DESC`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Database error' });
  }
});

// placeOrder used by public/index.html -> adapts to existing /api/orders logic
app.post('/placeOrder', async (req, res) => {
  const { customerID, restaurantID, items = [], locationID } = req.body;
  const CustomerID = Number(customerID);
  const RestaurantID = Number(restaurantID);
  const mappedItems = (items || []).map(i => ({ itemID: Number(i.itemID || i.ItemID), quantity: Number(i.qty || i.quantity || 1) }));
  
  let conn;
  try {
    conn = await dbp.getConnection();
    await conn.beginTransaction();

    // Calculate total amount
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

    // Get or create delivery location for customer
    let LocationID = Number(locationID) || null;
    if (!LocationID) {
      // Try to get first available location for this customer
      const [locations] = await conn.query(
        `SELECT LocationID FROM DeliveryLocation WHERE CustomerID = ? LIMIT 1`,
        [CustomerID]
      );
      
      if (locations.length > 0) {
        LocationID = locations[0].LocationID;
      } else {
        // Create a default location if none exists
        const [locResult] = await conn.query(
          `INSERT INTO DeliveryLocation (CustomerID, BuildingName, FloorNumber, BuildingHeight, Landmark)
           VALUES (?, 'Default Location', 1, 10.0, 'Default')`,
          [CustomerID]
        );
        LocationID = locResult.insertId;
      }
    }

    // Insert order
    const [orderResult] = await conn.query(
      `INSERT INTO Orders (TotalAmount, Status, CustomerID, RestaurantID, LocationID)
       VALUES (?, ?, ?, ?, ?)`,
      [total, 'Confirmed', CustomerID, RestaurantID, LocationID]
    );
    const orderID = orderResult.insertId;

    // Insert order details
    if (mappedItems.length) {
      const detailInserts = mappedItems.map(it => [orderID, it.itemID, it.quantity]);
      await conn.query(`INSERT INTO OrderDetails (OrderID, ItemID, Quantity) VALUES ?`, [detailInserts]);
    }

    // Create payment record (prepaid requirement - orders must be prepaid)
    await conn.query(
      `INSERT INTO Payment (OrderID, Amount, Method, Status)
       VALUES (?, ?, 'Online Payment', 'Completed')`,
      [orderID, total]
    );

    // Update order status to Paid after payment
    await conn.query(
      `UPDATE Orders SET Status = 'Paid' WHERE OrderID = ?`,
      [orderID]
    );

    await conn.commit();
    res.json({ success: true, message: 'Order placed successfully', orderID });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error('Error placing order:', err);
    res.status(500).json({ message: 'Could not place order', error: err.message });
  } finally {
    if (conn) conn.release();
  }
});

// Dashboard / management endpoints (reads + write actions)
app.get('/api/dashboard/stats', async (req, res) => {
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
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/dashboard/orders', async (req, res) => {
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
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/dashboard/drones', async (req, res) => {
  try {
    const [rows] = await dbp.query('SELECT * FROM Drone ORDER BY DroneID DESC');
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/dashboard/deliveries', async (req, res) => {
  try {
    const [rows] = await dbp.query(`
      SELECT d.*, o.OrderID, o.TotalAmount, dr.Model AS DroneModel
      FROM Delivery d
      LEFT JOIN Orders o ON d.OrderID = o.OrderID
      LEFT JOIN Drone dr ON d.DroneID = dr.DroneID
      ORDER BY d.StartTime DESC
    `);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Create a drone (called by the Create Drone modal)
app.post('/api/drones', async (req, res) => {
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
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Replace /api/assignDrone with defensive version
app.post('/api/assignDrone', async (req, res) => {
  const body = req.body || {};
  const orderID = Number(body.orderID || body.OrderID || body.orderId || 0);
  const requestedDroneID = body.droneID || body.DroneID || body.droneId ? Number(body.droneID || body.DroneID || body.droneId) : null;
  if (!orderID) return res.status(400).json({ message: 'orderID required' });

  let conn;
  try {
    conn = await dbp.getConnection();
    await conn.beginTransaction();

    let droneID = null;
    if (requestedDroneID) {
      // Use the specific drone if it is available
      const [rows] = await conn.query(`SELECT DroneID FROM Drone WHERE DroneID = ? AND Status = 'Available'`, [requestedDroneID]);
      if (rows.length) {
        droneID = rows[0].DroneID;
      }
    }

    if (!droneID) {
      // Fallback: pick the best available drone
      const [avail] = await conn.query(`SELECT DroneID FROM Drone WHERE Status = 'Available' ORDER BY MaxRange DESC LIMIT 1`);
      if (!avail.length) {
        await conn.rollback();
        return res.status(400).json({ success: false, message: 'No available drones' });
      }
      droneID = avail[0].DroneID;
    }

    await conn.query(
      `INSERT INTO Delivery (StartTime, Status, OrderID, DroneID) VALUES (NOW(), 'In Transit', ?, ?)`,
      [orderID, droneID]
    );
    await conn.query(`UPDATE Drone SET Status = 'In Use' WHERE DroneID = ?`, [droneID]);
    await conn.query(`UPDATE Orders SET Status = 'Assigned' WHERE OrderID = ?`, [orderID]);

    await conn.commit();
    res.json({ success: true, message: 'Drone assigned', droneID });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error(err);
    res.status(500).json({ message: 'Assign failed', error: err.message });
  } finally {
    if (conn) conn.release();
  }
});

// Replace /api/completeDelivery with defensive version
app.post('/api/completeDelivery', async (req, res) => {
  const body = req.body || {};
  const deliveryID = Number(body.deliveryID || body.DeliveryID || body.deliveryId || 0);
  const orderID = Number(body.orderID || body.OrderID || body.orderId || 0);

  if (!deliveryID && !orderID) return res.status(400).json({ message: 'deliveryID or orderID required' });

  let conn;
  try {
    conn = await db.promise().getConnection();
    await conn.beginTransaction();

    let rows;
    if (deliveryID) {
      [rows] = await conn.query(`SELECT DroneID, OrderID FROM Delivery WHERE DeliveryID = ?`, [deliveryID]);
    } else {
      [rows] = await conn.query(`SELECT DroneID, OrderID FROM Delivery WHERE OrderID = ? ORDER BY DeliveryID DESC LIMIT 1`, [orderID]);
    }

    if (!rows.length) {
      await conn.rollback();
      return res.status(404).json({ message: 'Delivery not found' });
    }

    const { DroneID: droneID, OrderID: orderIDfound } = rows[0];

    if (deliveryID) {
      await conn.query(`UPDATE Delivery SET Status = 'Completed', EndTime = NOW() WHERE DeliveryID = ?`, [deliveryID]);
    } else {
      await conn.query(`UPDATE Delivery SET Status = 'Completed', EndTime = NOW() WHERE OrderID = ?`, [orderID]);
    }
    if (droneID) await conn.query(`UPDATE Drone SET Status = 'Available' WHERE DroneID = ?`, [droneID]);
    if (orderIDfound) await conn.query(`UPDATE Orders SET Status = 'Completed' WHERE OrderID = ?`, [orderIDfound]);

    await conn.commit();
    res.json({ success: true, message: 'Delivery completed' });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error(err);
    res.status(500).json({ message: 'Could not complete delivery', error: err.message });
  } finally {
    if (conn) conn.release();
  }
});

// Orders + order details endpoints used elsewhere
app.get('/api/orders', async (req, res) => {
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
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/orderDetails/:orderId', async (req, res) => {
  try {
    const [rows] = await dbp.query(`
      SELECT od.*, m.Name, m.Price
      FROM OrderDetails od
      JOIN MenuItem m ON od.ItemID = m.ItemID
      WHERE od.OrderID = ?
    `, [req.params.orderId]);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Get payment information for an order
app.get('/api/payment/:orderId', async (req, res) => {
  try {
    const [rows] = await dbp.query(
      `SELECT * FROM Payment WHERE OrderID = ?`,
      [req.params.orderId]
    );
    res.json(rows.length > 0 ? rows[0] : null);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Get delivery information for an order
app.get('/api/delivery/:orderId', async (req, res) => {
  try {
    const [rows] = await dbp.query(`
      SELECT d.*, dr.Model AS DroneModel, dr.Capacity, dr.MaxHeight, dr.MaxRange
      FROM Delivery d
      LEFT JOIN Drone dr ON d.DroneID = dr.DroneID
      WHERE d.OrderID = ?
    `, [req.params.orderId]);
    res.json(rows.length > 0 ? rows[0] : null);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ✅ Start the server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
