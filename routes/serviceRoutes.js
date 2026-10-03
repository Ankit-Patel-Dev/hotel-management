const express = require("express");
const db = require("../config/db");

const router = express.Router();

router.get("/", async (req, res) => {
    
    try {
        const [rows] = await db.query("SELECT * FROM services");

        res.json(rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({
            error: "Failed to fetch services"
        });
    }
});

module.exports = router;

router.post("/", async (req, res) => {
    try {
        const { service_name, price, description, status } = req.body;

        const [result] = await db.query(
            `INSERT INTO services (service_name, price, description, status)
             VALUES (?, ?, ?, ?)`,
            [service_name, price, description, status || "Available"]
        );

        res.status(201).json({
            message: "Service created successfully",
            service_id: result.insertId
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({
            error: "Failed to create service"
        });
    }
});