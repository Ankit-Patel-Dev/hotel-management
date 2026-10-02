const express = require("express");
const db = require("../config/db");
const { requireRole } = require("../middleware/auth");

const router = express.Router();
const staffOnly = requireRole("admin", "manager", "receptionist");
const methods = ["Cash", "UPI", "Card"];

// one query gives the bill: room charge + services, and what is already paid
const BILL_SQL = `
    SELECT b.booking_id, b.booking_status,
           c.name AS customer_name,
           rt.type_name, r.room_number,
           DATE_FORMAT(b.check_in, '%Y-%m-%d') AS check_in,
           DATE_FORMAT(b.check_out, '%Y-%m-%d') AS check_out,
           DATEDIFF(b.check_out, b.check_in) AS nights,
           DATEDIFF(b.check_out, b.check_in) * rt.price_per_night AS room_charge,
           (SELECT COALESCE(SUM(su.quantity * s.price), 0)
              FROM service_usage su
              JOIN services s ON su.service_id = s.service_id
              WHERE su.booking_id = b.booking_id) AS services_total,
           (SELECT COALESCE(SUM(p.amount), 0)
              FROM payments p
              WHERE p.booking_id = b.booking_id AND p.payment_status = 'Paid') AS paid
    FROM bookings b
    JOIN customers c ON b.customer_id = c.customer_id
    JOIN rooms r ON b.room_id = r.room_id
    JOIN room_types rt ON r.room_type_id = rt.room_type_id
`;

function round(n) {
    return Math.round(n * 100) / 100;
}

// MySQL sends DECIMAL as text, so convert to numbers and add total and balance
function withTotals(row) {
    const room = Number(row.room_charge);
    const services = Number(row.services_total);
    const paid = Number(row.paid);
    return {
        ...row,
        room_charge: room,
        services_total: services,
        paid: paid,
        total: round(room + services),
        balance: round(room + services - paid)
    };
}

async function getBill(conn, bookingId) {
    const [rows] = await conn.query(BILL_SQL + " WHERE b.booking_id = ?", [bookingId]);
    return rows.length ? withTotals(rows[0]) : null;
}

// GET /api/payments/bills  (staff: bills of confirmed and completed bookings)
router.get("/bills", staffOnly, async (req, res) => {
    try {
        const [rows] = await db.query(
            BILL_SQL + " WHERE b.booking_status IN ('Confirmed', 'Completed') ORDER BY b.booking_id DESC"
        );
        res.json(rows.map(withTotals));
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load bills." });
    }
});

// GET /api/payments  (staff: all payments)
router.get("/", staffOnly, async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT p.payment_id, p.booking_id, p.amount, p.payment_method, p.payment_status,
                   DATE_FORMAT(p.payment_date, '%d %b %Y, %h:%i %p') AS payment_date,
                   c.name AS customer_name
            FROM payments p
            JOIN bookings b ON p.booking_id = b.booking_id
            JOIN customers c ON b.customer_id = c.customer_id
            ORDER BY p.payment_id DESC
        `);
        res.json(rows);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load payments." });
    }
});

// GET /api/payments/my-bills  (customer: own bills only)
router.get("/my-bills", requireRole("customer"), async (req, res) => {
    try {
        const [rows] = await db.query(
            BILL_SQL +
            " WHERE b.customer_id = ? AND b.booking_status IN ('Confirmed', 'Completed') ORDER BY b.booking_id DESC",
            [req.session.user.id]
        );
        res.json(rows.map(withTotals));
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load your bills." });
    }
});

// GET /api/payments/my  (customer: own payment history)
router.get("/my", requireRole("customer"), async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT p.payment_id, p.booking_id, p.amount, p.payment_method, p.payment_status,
                    DATE_FORMAT(p.payment_date, '%d %b %Y, %h:%i %p') AS payment_date
             FROM payments p
             JOIN bookings b ON p.booking_id = b.booking_id
             WHERE b.customer_id = ?
             ORDER BY p.payment_id DESC`,
            [req.session.user.id]
        );
        res.json(rows);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load your payments." });
    }
});

// POST /api/payments  (staff records a payment)
router.post("/", staffOnly, async (req, res) => {
    const bookingId = parseInt(req.body.booking_id);
    const amount = round(Number(req.body.amount));
    const method = String(req.body.method || "");

    if (!bookingId) return res.status(400).json({ error: "Choose a booking." });
    if (!(amount > 0)) return res.status(400).json({ error: "Enter a valid amount." });
    if (!methods.includes(method)) return res.status(400).json({ error: "Choose Cash, UPI or Card." });

    const conn = await db.getConnection();

    try {
        await conn.beginTransaction();

        // lock the booking, so two staff cannot overpay it at the same moment
        const [locked] = await conn.query(
            "SELECT booking_status FROM bookings WHERE booking_id = ? FOR UPDATE",
            [bookingId]
        );
        if (locked.length === 0) {
            await conn.rollback();
            return res.status(404).json({ error: "Booking not found." });
        }

        const status = locked[0].booking_status;
        if (status === "Pending") {
            await conn.rollback();
            return res.status(400).json({ error: "Confirm the booking before taking payment." });
        }
        if (status === "Cancelled") {
            await conn.rollback();
            return res.status(400).json({ error: "This booking is cancelled." });
        }

        const bill = await getBill(conn, bookingId);
        if (amount > bill.balance + 0.001) {
            await conn.rollback();
            return res.status(400).json({ error: "Amount is more than the balance due (\u20B9" + bill.balance + ")." });
        }

        await conn.query(
            "INSERT INTO payments (booking_id, amount, payment_method, payment_status) VALUES (?, ?, ?, 'Paid')",
            [bookingId, amount, method]
        );

        await conn.commit();
        res.status(201).json({
            message: "Payment recorded.",
            balance: round(bill.balance - amount)
        });
    } catch (err) {
        await conn.rollback();
        console.log(err);
        res.status(500).json({ error: "Could not record the payment." });
    } finally {
        conn.release();
    }
});

// PUT /api/payments/:id/refund  (admin and manager only)
router.put("/:id/refund", requireRole("admin", "manager"), async (req, res) => {
    try {
        const [result] = await db.query(
            "UPDATE payments SET payment_status = 'Refunded' WHERE payment_id = ? AND payment_status = 'Paid'",
            [req.params.id]
        );
        if (result.affectedRows === 0) {
            return res.status(400).json({ error: "This payment cannot be refunded." });
        }
        res.json({ message: "Payment marked as refunded." });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not refund the payment." });
    }
});

module.exports = router;