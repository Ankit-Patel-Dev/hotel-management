const express = require("express");
const db = require("../config/db");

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
async function getRoomTypes(checkin, checkout, typeId) {
    let sql = `
        SELECT rt.room_type_id, rt.type_name, rt.price_per_night,
               rt.capacity, rt.description,
               COUNT(r.room_id) AS available_rooms
        FROM room_types rt
        LEFT JOIN rooms r
            ON r.room_type_id = rt.room_type_id
            AND r.status <> 'Maintenance'`;
    const values = [];

    // with dates: skip rooms that have an overlapping booking
    if (checkin && checkout) {
        sql += `
            AND r.room_id NOT IN (
                SELECT room_id FROM bookings
                WHERE booking_status IN ('Pending', 'Confirmed')
                AND check_in < ? AND check_out > ?
            )`;
        values.push(checkout, checkin);
    }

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

// GET /api/rooms  (every individual room, used later by the dashboards)
router.get("/", async (req, res) => {
    try {
        const [rooms] = await db.query(`
            SELECT rooms.*, room_types.type_name, room_types.price_per_night
            FROM rooms
            JOIN room_types
            ON rooms.room_type_id = room_types.room_type_id
            ORDER BY rooms.room_number
        `);
        res.json(rooms);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load rooms." });
    }
});

module.exports = router;