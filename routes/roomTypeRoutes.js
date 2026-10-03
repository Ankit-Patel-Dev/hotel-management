const express = require("express");
const db = require("../config/db");
const { requireRole } = require("../middleware/auth");

const router = express.Router();
const adminOnly = requireRole("admin");

// returns an error text or null
function check(body) {
    const name = String(body.type_name || "").trim();
    const price = Number(body.price_per_night);
    const capacity = parseInt(body.capacity);

    if (name.length < 2 || name.length > 50) return "Enter a room type name (2 to 50 characters).";
    if (!(price > 0 && price <= 9999999)) return "Enter a valid price per night.";
    if (!(capacity >= 1 && capacity <= 10)) return "Capacity must be between 1 and 10.";
    return null;
}

// GET /api/room-types  (admin and manager, with the number of rooms of each type)
router.get("/", requireRole("admin", "manager"), async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT rt.room_type_id, rt.type_name, rt.price_per_night, rt.capacity, rt.description,
                    COUNT(r.room_id) AS room_count
             FROM room_types rt
             LEFT JOIN rooms r ON r.room_type_id = rt.room_type_id
             GROUP BY rt.room_type_id
             ORDER BY rt.price_per_night`
        );
        res.json(rows);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load room types." });
    }
});

// POST /api/room-types
router.post("/", adminOnly, async (req, res) => {
    const message = check(req.body);
    if (message) return res.status(400).json({ error: message });

    try {
        await db.query(
            "INSERT INTO room_types (type_name, price_per_night, capacity, description) VALUES (?, ?, ?, ?)",
            [req.body.type_name.trim(), Number(req.body.price_per_night), parseInt(req.body.capacity), req.body.description || null]
        );
        res.status(201).json({ message: "Room type added." });
    } catch (err) {
        if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "A room type with this name already exists." });
        }
        console.log(err);
        res.status(500).json({ error: "Could not add the room type." });
    }
});

// PUT /api/room-types/:id
router.put("/:id", adminOnly, async (req, res) => {
    const message = check(req.body);
    if (message) return res.status(400).json({ error: message });

    try {
        const [result] = await db.query(
            "UPDATE room_types SET type_name = ?, price_per_night = ?, capacity = ?, description = ? WHERE room_type_id = ?",
            [req.body.type_name.trim(), Number(req.body.price_per_night), parseInt(req.body.capacity), req.body.description || null, req.params.id]
        );
        if (result.affectedRows === 0) return res.status(404).json({ error: "Room type not found." });
        res.json({ message: "Room type updated." });
    } catch (err) {
        if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "A room type with this name already exists." });
        }
        console.log(err);
        res.status(500).json({ error: "Could not update the room type." });
    }
});

// DELETE /api/room-types/:id  (only when no room uses it)
router.delete("/:id", adminOnly, async (req, res) => {
    try {
        const [used] = await db.query(
            "SELECT COUNT(*) AS total FROM rooms WHERE room_type_id = ?",
            [req.params.id]
        );
        if (used[0].total > 0) {
            return res.status(409).json({ error: "This type has " + used[0].total + " room(s). Move or delete them first." });
        }

        const [result] = await db.query("DELETE FROM room_types WHERE room_type_id = ?", [req.params.id]);
        if (result.affectedRows === 0) return res.status(404).json({ error: "Room type not found." });
        res.json({ message: "Room type deleted." });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not delete the room type." });
    }
});

module.exports = router;