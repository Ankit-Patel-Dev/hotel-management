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
                    DATEDIFF(b.check_out, b.check_in) * rt.price_per_night AS total,
                    (SELECT COUNT(*) FROM reviews rv WHERE rv.booking_id = b.booking_id) AS reviewed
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
// ================= Staff section =================

const staffOnly = requireRole("admin", "manager", "receptionist");

// GET /api/bookings/stats  (numbers for the dashboard cards)
router.get("/stats", staffOnly, async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT
              (SELECT COUNT(*) FROM bookings WHERE booking_status = 'Pending') AS pending,
              (SELECT COUNT(*) FROM bookings
                 WHERE booking_status = 'Confirmed' AND check_in = CURDATE()) AS arrivals,
              (SELECT COUNT(*) FROM rooms WHERE status = 'Occupied') AS in_house,
              (SELECT COUNT(*) FROM bookings b JOIN rooms r ON b.room_id = r.room_id
                 WHERE b.booking_status = 'Confirmed' AND r.status = 'Occupied'
                 AND b.check_in <= CURDATE() AND b.check_out = CURDATE()) AS departures,
              (SELECT COUNT(*) FROM rooms WHERE status = 'Available') AS rooms_free
        `);
        res.json(rows[0]);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load stats." });
    }
});

// GET /api/bookings  (all bookings with guest and room details)
router.get("/", staffOnly, async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT b.booking_id, b.booking_status,
                   DATE_FORMAT(b.check_in, '%Y-%m-%d') AS check_in,
                   DATE_FORMAT(b.check_out, '%Y-%m-%d') AS check_out,
                   DATEDIFF(b.check_out, b.check_in) AS nights,
                   c.name AS customer_name, c.phone,
                   r.room_number, r.status AS room_status, rt.type_name,
                   DATEDIFF(b.check_out, b.check_in) * rt.price_per_night AS total,
                   -- "in house" needs the recorded stamp as well as the room
                   -- status, so a room occupied by another booking cannot mark
                   -- this one as checked in, and it matches the report
                   (b.booking_status = 'Confirmed' AND b.checked_in_at IS NOT NULL
                    AND r.status = 'Occupied' AND b.check_in <= CURDATE()) AS checked_in,
                   (b.booking_status = 'Confirmed' AND b.checked_in_at IS NOT NULL
                    AND r.status = 'Occupied' AND b.check_in <= CURDATE()
                    AND b.check_out > CURDATE()) AS early_checkout,
                   DATE_FORMAT(b.checked_in_at, '%d %b %Y, %h:%i %p') AS checked_in_at_text,
                   DATE_FORMAT(b.checked_out_at, '%d %b %Y, %h:%i %p') AS checked_out_at_text
            FROM bookings b
            JOIN customers c ON b.customer_id = c.customer_id
            JOIN rooms r ON b.room_id = r.room_id
            JOIN room_types rt ON r.room_type_id = rt.room_type_id
            ORDER BY b.booking_id DESC
        `);
        res.json(rows);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load bookings." });
    }
});

// runs one staff action inside a transaction, with the booking and room rows locked
function staffAction(rule) {
    return async function (req, res) {
        const conn = await db.getConnection();
        try {
            await conn.beginTransaction();

            const [found] = await conn.query(
                `SELECT b.booking_id, b.booking_status, b.room_id,
                        b.check_in <= CURDATE() AS started,
                        b.check_out > CURDATE() AS not_expired,
                        r.status AS room_status
                 FROM bookings b
                 JOIN rooms r ON b.room_id = r.room_id
                 WHERE b.booking_id = ? FOR UPDATE`,
                [req.params.id]
            );

            if (found.length === 0) {
                await conn.rollback();
                return res.status(404).json({ error: "Booking not found." });
            }

            // the third argument is the staff member's name, so check-in / check-out
            // can record who did it (the session holds { id, name, role })
            const result = await rule(conn, found[0], String(req.session.user.name || "").trim());

            if (result.error) {
                await conn.rollback();
                return res.status(400).json({ error: result.error });
            }

            await conn.commit();
            res.json({ message: result.message });
        } catch (err) {
            await conn.rollback();
            console.log(err);
            res.status(500).json({ error: "Action failed." });
        } finally {
            conn.release();
        }
    };
}

// PUT /api/bookings/:id/confirm
router.put("/:id/confirm", staffOnly, staffAction(async function (conn, b) {
    if (b.booking_status !== "Pending") {
        return { error: "Only pending bookings can be confirmed." };
    }
    await conn.query("UPDATE bookings SET booking_status = 'Confirmed' WHERE booking_id = ?", [b.booking_id]);
    return { message: "Booking confirmed." };
}));

// PUT /api/bookings/:id/checkin
// Also stamps the moment it happened and who did it: the report reads those
// two columns instead of the planned booking dates.
router.put("/:id/checkin", staffOnly, staffAction(async function (conn, b, staffName) {
    if (b.booking_status !== "Confirmed") return { error: "Confirm the booking first." };
    if (!b.started) return { error: "Check-in date has not arrived yet." };
    if (!b.not_expired) return { error: "This booking has already ended." };
    if (b.room_status !== "Available") return { error: "Room is not ready (it is " + b.room_status + ")." };

    await conn.query("UPDATE rooms SET status = 'Occupied' WHERE room_id = ?", [b.room_id]);
    await conn.query(
        "UPDATE bookings SET checked_in_at = NOW(), checked_in_by = ? WHERE booking_id = ?",
        [staffName || null, b.booking_id]
    );
    return { message: "Guest checked in. Room is now Occupied." };
}));

// PUT /api/bookings/:id/checkout
router.put("/:id/checkout", staffOnly, staffAction(async function (conn, b, staffName) {
    if (b.booking_status !== "Confirmed" || b.room_status !== "Occupied" || !b.started) {
        return { error: "This guest is not checked in." };
    }
    await conn.query(
        "UPDATE bookings SET booking_status = 'Completed', checked_out_at = NOW(), checked_out_by = ? WHERE booking_id = ?",
        [staffName || null, b.booking_id]
    );
    await conn.query("UPDATE rooms SET status = 'Available' WHERE room_id = ?", [b.room_id]);
    return { message: "Guest checked out. Booking completed and room is Available." };
}));

// PUT /api/bookings/:id/staff-cancel
router.put("/:id/staff-cancel", staffOnly, staffAction(async function (conn, b) {
    if (b.booking_status !== "Pending" && b.booking_status !== "Confirmed") {
        return { error: "This booking cannot be cancelled." };
    }
    if (b.room_status === "Occupied" && b.started) {
        return { error: "Guest is checked in. Check out instead." };
    }
    await conn.query("UPDATE bookings SET booking_status = 'Cancelled' WHERE booking_id = ?", [b.booking_id]);
    return { message: "Booking cancelled." };
}));

module.exports = router;