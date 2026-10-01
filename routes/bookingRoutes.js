const express = require("express");
const db = require("../config/db");
const { requireRole } = require("../middleware/auth");

const router = express.Router();

// today's date as 2026-10-01 (local time)
function localToday() {
    const d = new Date();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + month + "-" + day;
}

// POST /api/bookings  (customers only)
router.post("/", requireRole("customer"), async (req, res) => {
    const typeId = parseInt(req.body.room_type_id);
    const checkin = String(req.body.checkin || "");
    const checkout = String(req.body.checkout || "");
    const guests = parseInt(req.body.guests) || 1;

    // the server checks everything again
    const pattern = /^\d{4}-\d{2}-\d{2}$/;
    if (!typeId) return res.status(400).json({ error: "Choose a room type." });
    if (!pattern.test(checkin) || !pattern.test(checkout)) {
        return res.status(400).json({ error: "Dates must look like 2026-11-10." });
    }
    if (checkin < localToday()) return res.status(400).json({ error: "Check-in cannot be in the past." });
    if (checkout <= checkin) return res.status(400).json({ error: "Check-out must be after check-in." });

    const conn = await db.getConnection();

    try {
        await conn.beginTransaction();

        // lock this room type, so two people cannot book the last room at the same moment
        const [types] = await conn.query(
            "SELECT room_type_id, type_name, price_per_night, capacity FROM room_types WHERE room_type_id = ? FOR UPDATE",
            [typeId]
        );
        if (types.length === 0) {
            await conn.rollback();
            return res.status(404).json({ error: "Room type not found." });
        }
        const type = types[0];

        if (guests < 1 || guests > type.capacity) {
            await conn.rollback();
            return res.status(400).json({ error: "This room allows up to " + type.capacity + " guests." });
        }

        // find one free room of this type (no overlapping booking)
        const [free] = await conn.query(
            `SELECT room_id, room_number FROM rooms
             WHERE room_type_id = ? AND status <> 'Maintenance'
             AND room_id NOT IN (
                 SELECT room_id FROM bookings
                 WHERE booking_status IN ('Pending', 'Confirmed')
                 AND check_in < ? AND check_out > ?
             )
             ORDER BY room_number LIMIT 1`,
            [typeId, checkout, checkin]
        );

        if (free.length === 0) {
            await conn.rollback();
            return res.status(409).json({ error: "Sorry, this room type is sold out for these dates." });
        }

        const [result] = await conn.query(
            "INSERT INTO bookings (customer_id, room_id, check_in, check_out) VALUES (?, ?, ?, ?)",
            [req.session.user.id, free[0].room_id, checkin, checkout]
        );

        await conn.commit();

        const nights = (Date.parse(checkout) - Date.parse(checkin)) / (1000 * 60 * 60 * 24);

        res.status(201).json({
            message: "Booking created. Waiting for confirmation from the hotel.",
            booking_id: result.insertId,
            room_type: type.type_name,
            nights: nights,
            total: nights * Number(type.price_per_night)
        });
    } catch (err) {
        await conn.rollback();
        console.log(err);
        res.status(500).json({ error: "Could not create the booking." });
    } finally {
        conn.release();
    }
});

// GET /api/bookings/my  (the logged-in customer's own bookings)
router.get("/my", requireRole("customer"), async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT b.booking_id, b.booking_status,
                    DATE_FORMAT(b.check_in, '%Y-%m-%d') AS check_in,
                    DATE_FORMAT(b.check_out, '%Y-%m-%d') AS check_out,
                    DATEDIFF(b.check_out, b.check_in) AS nights,
                    r.room_number, rt.type_name, rt.price_per_night,
                    DATEDIFF(b.check_out, b.check_in) * rt.price_per_night AS total
             FROM bookings b
             JOIN rooms r ON b.room_id = r.room_id
             JOIN room_types rt ON r.room_type_id = rt.room_type_id
             WHERE b.customer_id = ?
             ORDER BY b.booking_id DESC`,
            [req.session.user.id]
        );
        res.json(rows);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load your bookings." });
    }
});

// PUT /api/bookings/:id/cancel  (only your own booking)
router.put("/:id/cancel", requireRole("customer"), async (req, res) => {
    try {
        const [result] = await db.query(
            `UPDATE bookings SET booking_status = 'Cancelled'
             WHERE booking_id = ? AND customer_id = ?
             AND booking_status IN ('Pending', 'Confirmed')`,
            [req.params.id, req.session.user.id]
        );

        if (result.affectedRows === 0) {
            return res.status(400).json({ error: "This booking cannot be cancelled." });
        }
        res.json({ message: "Booking cancelled." });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not cancel the booking." });
    }
});

module.exports = router;