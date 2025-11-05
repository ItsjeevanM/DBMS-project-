// In file: server.js
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// --- Load all your routes ---
app.use('/api/customers', require('./routes/customer'));
app.use('/api/restaurants', require('./routes/resturants'));
app.use('/api/orders', require('./routes/order'));
app.use('/api/drones', require('./routes/drones'));
app.use('/api/dashboard', require('./routes/dashboard'));

// Catch-all handler: return index.html for any non-API route (supports client-side routing)
app.use((req, res) => {
  res.sendFile('index.html', { root: './public' });
});

// ✅ Start the server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});