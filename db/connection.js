// In file: db/connection.js
const mysql = require("mysql2");
const dotenv = require("dotenv");

dotenv.config();

const db = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASS || "jeeva", // Make sure this matches your .env
  database: "food_drone",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// Create a promise-wrapped pool for async/await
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

// Export the promise-wrapped pool
module.exports = dbp;