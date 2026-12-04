const express = require("express");
const db = require("../config/db");
const { requireRole } = require("../middleware/auth");

const staffOnly = requireRole("admin", "manager", "receptionist");
const manageOnly = requireRole("admin", "manager");

const router = express.Router();

// returns an error text if the dates are wrong, otherwise null
function checkDates(checkin, checkout) {
    const pattern = /^\d{4}-\d{2}-\d{2}$/;
    if (!pattern.test(checkin) || !pattern.test(checkout)) {
        return "Dates must look like 2026-11-10.";
    }
    if (checkout <= checkin) {
        return "Check-out must be after check-in.";
    }
    return null;
}

// room types with the number of rooms still free
// room types with the number of rooms still free
async function getRoomTypes(checkin, checkout, typeId) {
    const values = [];

    // rooms that can be sold (not in maintenance)
    let roomFilter = "status <> 'Maintenance'";

    // with dates: also skip rooms that have an overlapping booking
    // (this subquery is inside a derived table, which TiDB allows)
    if (checkin && checkout) {
        roomFilter += ` AND room_id NOT IN (
            SELECT room_id FROM bookings
            WHERE booking_status IN ('Pending', 'Confirmed')
            AND check_in < ? AND check_out > ?
        )`;
        values.push(checkout, checkin);
    }

    let sql = `
        SELECT rt.room_type_id, rt.type_name, rt.price_per_night,
               rt.capacity, rt.description,
               COUNT(r.room_id) AS available_rooms
        FROM room_types rt
        LEFT JOIN (SELECT * FROM rooms WHERE ${roomFilter}) r
            ON r.room_type_id = rt.room_type_id`;

    if (typeId) {
        sql += " WHERE rt.room_type_id = ?";
        values.push(typeId);
    }

    sql += " GROUP BY rt.room_type_id ORDER BY rt.price_per_night";

    const [rows] = await db.query(sql, values);
    return rows;
}

// GET /api/rooms/types  (optional ?checkin=...&checkout=...)
router.get("/types", async (req, res) => {
    const { checkin, checkout } = req.query;

    if (checkin || checkout) {
        const message = checkDates(checkin, checkout);
        if (message) return res.status(400).json({ error: message });
    }

    try {
        const types = await getRoomTypes(checkin, checkout);
        res.json(types);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load room types." });
    }
});

// GET /api/rooms/types/3
router.get("/types/:id", async (req, res) => {
    const { checkin, checkout } = req.query;

    if (checkin || checkout) {
        const message = checkDates(checkin, checkout);
        if (message) return res.status(400).json({ error: message });
    }

    try {
        const types = await getRoomTypes(checkin, checkout, req.params.id);
        if (types.length === 0) {
            return res.status(404).json({ error: "Room type not found." });
        }
        res.json(types[0]);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load room type." });
    }
});

// GET /api/rooms  (staff: every individual room)
router.get("/", staffOnly, async (req, res) => {
    try {
        const [rooms] = await db.query(`
            SELECT r.room_id, r.room_number, r.room_type_id, r.floor, r.status,
                   rt.type_name, rt.price_per_night,
                   (SELECT COUNT(*) FROM bookings b WHERE b.room_id = r.room_id) AS booking_count
            FROM rooms r
            JOIN room_types rt ON r.room_type_id = rt.room_type_id
            ORDER BY r.room_number
        `);
        res.json(rooms);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load rooms." });
    }
});

// ---------- room management ----------

// returns { error } or { data }
function readRoom(body) {
    const number = String(body.room_number || "").trim();
    const typeId = parseInt(body.room_type_id);
    const floor = parseInt(body.floor);

    if (!/^[A-Za-z0-9-]{1,10}$/.test(number)) return { error: "Room number: 1 to 10 letters or digits." };
    if (!typeId) return { error: "Choose a room type." };
    if (!Number.isInteger(floor) || floor < 0 || floor > 50) return { error: "Floor must be between 0 and 50." };

    return { data: { number, typeId, floor } };
}

// POST /api/rooms
router.post("/", manageOnly, async (req, res) => {
    const checked = readRoom(req.body);
    if (checked.error) return res.status(400).json({ error: checked.error });
    const r = checked.data;

    // a new room is Available or Maintenance. Occupied is set only by check-in
    const status = req.body.status === "Maintenance" ? "Maintenance" : "Available";

    try {
        const [types] = await db.query("SELECT room_type_id FROM room_types WHERE room_type_id = ?", [r.typeId]);
        if (types.length === 0) return res.status(400).json({ error: "Room type not found." });

        await db.query(
            "INSERT INTO rooms (room_number, room_type_id, floor, status) VALUES (?, ?, ?, ?)",
            [r.number, r.typeId, r.floor, status]
        );
        res.status(201).json({ message: "Room " + r.number + " added." });
    } catch (err) {
        if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "Room number " + r.number + " already exists." });
        }
        console.log(err);
        res.status(500).json({ error: "Could not add the room." });
    }
});

// PUT /api/rooms/:id  (number, type and floor)
router.put("/:id", manageOnly, async (req, res) => {
    const checked = readRoom(req.body);
    if (checked.error) return res.status(400).json({ error: checked.error });
    const r = checked.data;

    try {
        const [rooms] = await db.query("SELECT room_type_id FROM rooms WHERE room_id = ?", [req.params.id]);
        if (rooms.length === 0) return res.status(404).json({ error: "Room not found." });

        // changing the type changes the price, so it is blocked while bookings are coming up
        if (rooms[0].room_type_id !== r.typeId) {
            const [types] = await db.query("SELECT room_type_id FROM room_types WHERE room_type_id = ?", [r.typeId]);
            if (types.length === 0) return res.status(400).json({ error: "Room type not found." });

            const [upcoming] = await db.query(
                `SELECT COUNT(*) AS total FROM bookings
                 WHERE room_id = ? AND booking_status IN ('Pending', 'Confirmed') AND check_out >= CURDATE()`,
                [req.params.id]
            );
            if (upcoming[0].total > 0) {
                return res.status(400).json({ error: "This room has upcoming bookings, so its type cannot change." });
            }
        }

        await db.query(
            "UPDATE rooms SET room_number = ?, room_type_id = ?, floor = ? WHERE room_id = ?",
            [r.number, r.typeId, r.floor, req.params.id]
        );
        res.json({ message: "Room updated." });
    } catch (err) {
        if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "Room number " + r.number + " already exists." });
        }
        console.log(err);
        res.status(500).json({ error: "Could not update the room." });
    }
});

// PUT /api/rooms/:id/status  (Available or Maintenance only)
router.put("/:id/status", manageOnly, async (req, res) => {
    const status = req.body.status;
    if (status !== "Available" && status !== "Maintenance") {
        return res.status(400).json({ error: "Status must be Available or Maintenance." });
    }

    try {
        const [rooms] = await db.query("SELECT room_number, status FROM rooms WHERE room_id = ?", [req.params.id]);
        if (rooms.length === 0) return res.status(404).json({ error: "Room not found." });

        if (rooms[0].status === "Occupied") {
            return res.status(400).json({ error: "A guest is checked in. Check them out first." });
        }

        let note = "";
        if (status === "Maintenance") {
            // a stay that covers today blocks maintenance
            const [now] = await db.query(
                `SELECT COUNT(*) AS total FROM bookings
                 WHERE room_id = ? AND booking_status IN ('Pending', 'Confirmed')
                 AND check_in <= CURDATE() AND check_out > CURDATE()`,
                [req.params.id]
            );
            if (now[0].total > 0) {
                return res.status(400).json({ error: "A booking covers today. Cancel or move it first." });
            }

            // future bookings are allowed, but the staff should know
            const [later] = await db.query(
                `SELECT COUNT(*) AS total FROM bookings
                 WHERE room_id = ? AND booking_status IN ('Pending', 'Confirmed') AND check_in > CURDATE()`,
                [req.params.id]
            );
            if (later[0].total > 0) {
                note = " Note: " + later[0].total + " upcoming booking(s) still use this room.";
            }
        }

        await db.query("UPDATE rooms SET status = ? WHERE room_id = ?", [status, req.params.id]);
        res.json({ message: "Room " + rooms[0].room_number + " is now " + status + "." + note });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not change the room status." });
    }
});

// DELETE /api/rooms/:id  (admin only, and only if the room never had a booking)
router.delete("/:id", requireRole("admin"), async (req, res) => {
    try {
        const [used] = await db.query("SELECT COUNT(*) AS total FROM bookings WHERE room_id = ?", [req.params.id]);
        if (used[0].total > 0) {
            return res.status(409).json({ error: "This room has booking history. Set it to Maintenance instead." });
        }

        const [result] = await db.query("DELETE FROM rooms WHERE room_id = ?", [req.params.id]);
        if (result.affectedRows === 0) return res.status(404).json({ error: "Room not found." });
        res.json({ message: "Room deleted." });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not delete the room." });
    }
});

module.exports = router;