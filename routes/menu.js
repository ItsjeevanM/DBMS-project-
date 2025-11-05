import express from "express";
import db from "../db/connection.js";

const router = express.Router();

// Get menu items by restaurant
router.get("/:restaurantID", (req, res) => {
  const { restaurantID } = req.params;
  const sql = "SELECT * FROM MenuItem WHERE RestaurantID = ?";
  db.query(sql, [restaurantID], (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results);
  });
});

export default router;
