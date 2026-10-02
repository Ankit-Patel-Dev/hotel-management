const express = require("express");
const bcrypt = require("bcrypt");
const db = require("../config/db");
const { requireRole } = require("../middleware/auth");

const router = express.Router();
const idTypes = ["Aadhaar", "Passport", "Driving License", "Voter ID", "PAN"];

// GET /api/customers/me  (own profile, no password hash)
router.get("/me", requireRole("customer"), async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT name, email, phone, address, id_proof_type, id_proof_number
             FROM customers WHERE customer_id = ?`,
            [req.session.user.id]
        );
        if (rows.length === 0) return res.status(404).json({ error: "Profile not found." });
        res.json(rows[0]);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load your profile." });
    }
});

// PUT /api/customers/me  (update own profile)
router.put("/me", requireRole("customer"), async (req, res) => {
    const name = String(req.body.name || "").trim();
    const phone = String(req.body.phone || "").trim();
    const address = String(req.body.address || "").trim();
    const idType = String(req.body.id_proof_type || "").trim();
    const idNumber = String(req.body.id_proof_number || "").trim();

    if (name.length < 3) return res.status(400).json({ error: "Enter your full name." });
    if (!/^[0-9]{10}$/.test(phone)) return res.status(400).json({ error: "Enter a 10-digit phone number." });
    if (address.length > 500) return res.status(400).json({ error: "Address is too long." });

    // ID proof is optional, but type and number go together
    if (idType !== "" || idNumber !== "") {
        if (!idTypes.includes(idType)) return res.status(400).json({ error: "Choose an ID proof type." });
        if (!/^[A-Za-z0-9]{4,30}$/.test(idNumber)) {
            return res.status(400).json({ error: "ID number must be 4 to 30 letters or digits." });
        }
    }

    try {
        await db.query(
            `UPDATE customers
             SET name = ?, phone = ?, address = ?, id_proof_type = ?, id_proof_number = ?
             WHERE customer_id = ?`,
            [name, phone, address || null, idType || null, idNumber || null, req.session.user.id]
        );

        // keep the navbar name in sync
        req.session.user.name = name;
        res.json({ message: "Profile updated." });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not update your profile." });
    }
});

// PUT /api/customers/password  (needs the current password)
router.put("/password", requireRole("customer"), async (req, res) => {
    const current = String(req.body.current_password || "");
    const next = String(req.body.new_password || "");

    if (next.length < 6) return res.status(400).json({ error: "New password must be at least 6 characters." });

    try {
        const [rows] = await db.query(
            "SELECT password_hash FROM customers WHERE customer_id = ?",
            [req.session.user.id]
        );
        const ok = rows.length > 0 && await bcrypt.compare(current, rows[0].password_hash);
        if (!ok) return res.status(400).json({ error: "Current password is wrong." });

        const hash = await bcrypt.hash(next, 10);
        await db.query("UPDATE customers SET password_hash = ? WHERE customer_id = ?", [hash, req.session.user.id]);
        res.json({ message: "Password changed." });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not change the password." });
    }
});

// GET /api/customers/summary  (numbers for the dashboard)
router.get("/summary", requireRole("customer"), async (req, res) => {
    const id = req.session.user.id;

    try {
        // next stay: nearest pending or confirmed booking that has not ended
        const [next] = await db.query(
            `SELECT b.booking_id, b.booking_status,
                    DATE_FORMAT(b.check_in, '%d %b %Y') AS check_in,
                    DATE_FORMAT(b.check_out, '%d %b %Y') AS check_out,
                    DATEDIFF(b.check_out, b.check_in) AS nights,
                    r.room_number, rt.type_name
             FROM bookings b
             JOIN rooms r ON b.room_id = r.room_id
             JOIN room_types rt ON r.room_type_id = rt.room_type_id
             WHERE b.customer_id = ?
             AND b.booking_status IN ('Pending', 'Confirmed')
             AND b.check_out >= CURDATE()
             ORDER BY b.check_in LIMIT 1`,
            [id]
        );

        const [counts] = await db.query(
            `SELECT COUNT(*) AS total,
                    SUM(booking_status IN ('Pending', 'Confirmed') AND check_out >= CURDATE()) AS active
             FROM bookings WHERE customer_id = ?`,
            [id]
        );

        // balance due = room charge + services - payments, over confirmed and completed bookings
        const [money] = await db.query(
            `SELECT COALESCE(SUM(room + services - paid), 0) AS balance FROM (
                SELECT DATEDIFF(b.check_out, b.check_in) * rt.price_per_night AS room,
                       (SELECT COALESCE(SUM(su.quantity * s.price), 0)
                          FROM service_usage su JOIN services s ON su.service_id = s.service_id
                          WHERE su.booking_id = b.booking_id) AS services,
                       (SELECT COALESCE(SUM(p.amount), 0)
                          FROM payments p
                          WHERE p.booking_id = b.booking_id AND p.payment_status = 'Paid') AS paid
                FROM bookings b
                JOIN rooms r ON b.room_id = r.room_id
                JOIN room_types rt ON r.room_type_id = rt.room_type_id
                WHERE b.customer_id = ? AND b.booking_status IN ('Confirmed', 'Completed')
             ) t`,
            [id]
        );

        res.json({
            next_stay: next[0] || null,
            total_bookings: Number(counts[0].total),
            active_bookings: Number(counts[0].active || 0),
            balance_due: Number(money[0].balance)
        });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load the dashboard." });
    }
});

module.exports = router;