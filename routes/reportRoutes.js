const express = require("express");
const db = require("../config/db");
const { requireRole } = require("../middleware/auth");

const router = express.Router();

// MySQL sends DECIMAL and SUM() as text, so convert the chosen columns to numbers
function numbers(rows, columns) {
    return rows.map(function (row) {
        const copy = { ...row };
        columns.forEach(function (c) { copy[c] = Number(copy[c] || 0); });
        return copy;
    });
}

function round2(n) {
    return Math.round(n * 100) / 100;
}

// the last n months, oldest first, like { key: "2026-10", label: "Oct 2026" }
function lastMonths(n) {
    const list = [];
    const now = new Date();
    for (let i = n - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        list.push({
            key: d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"),
            label: d.toLocaleString("en-US", { month: "short", year: "numeric" })
        });
    }
    return list;
}

// GET /api/reports  (admin and manager only)
router.get("/", requireRole("admin", "manager"), async (req, res) => {
    try {
        const [
            [monthly], [methods], [roomTypes], [services], [customers],
            [balances], [bookingStatus], [roomStatus], [nights], [roomCount], [totals]
        ] = await Promise.all([

            // 1. revenue per month (paid payments only)
            db.query(`
                SELECT DATE_FORMAT(payment_date, '%Y-%m') AS month_key, SUM(amount) AS revenue
                FROM payments
                WHERE payment_status = 'Paid'
                AND payment_date >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 5 MONTH)
                GROUP BY month_key
                ORDER BY month_key`),

            // 2. revenue by payment method
            db.query(`
                SELECT payment_method, COUNT(*) AS payments, SUM(amount) AS revenue
                FROM payments
                WHERE payment_status = 'Paid'
                GROUP BY payment_method
                ORDER BY revenue DESC`),

            // 3. room type performance (LEFT JOIN keeps types with no bookings)
            db.query(`
                SELECT rt.type_name,
                       COUNT(b.booking_id) AS bookings,
                       COALESCE(SUM(DATEDIFF(b.check_out, b.check_in)), 0) AS nights,
                       COALESCE(SUM(DATEDIFF(b.check_out, b.check_in) * rt.price_per_night), 0) AS booked_value
                FROM room_types rt
                LEFT JOIN rooms r ON r.room_type_id = rt.room_type_id
                LEFT JOIN bookings b ON b.room_id = r.room_id
                     AND b.booking_status IN ('Confirmed', 'Completed')
                GROUP BY rt.room_type_id
                ORDER BY bookings DESC, rt.type_name`),

            // 4. services by revenue
            db.query(`
                SELECT s.service_name,
                       COALESCE(SUM(su.quantity), 0) AS used,
                       COALESCE(SUM(su.quantity * s.price), 0) AS revenue
                FROM services s
                LEFT JOIN service_usage su ON su.service_id = s.service_id
                GROUP BY s.service_id
                ORDER BY revenue DESC, s.service_name`),

            // 5. top customers by amount paid
            db.query(`
                SELECT c.customer_id, c.name,
                       COUNT(DISTINCT b.booking_id) AS bookings,
                       COALESCE(SUM(CASE WHEN p.payment_status = 'Paid' THEN p.amount END), 0) AS paid
                FROM customers c
                JOIN bookings b ON b.customer_id = c.customer_id AND b.booking_status <> 'Cancelled'
                LEFT JOIN payments p ON p.booking_id = b.booking_id
                GROUP BY c.customer_id, c.name
                ORDER BY paid DESC, bookings DESC
                LIMIT 5`),

            // 6. unpaid balances: bill = room charge + services, minus paid
            db.query(`
                SELECT t.booking_id, t.customer_name, t.total, t.paid, t.total - t.paid AS balance
                FROM (
                    SELECT b.booking_id, c.name AS customer_name,
                           DATEDIFF(b.check_out, b.check_in) * rt.price_per_night
                           + (SELECT COALESCE(SUM(su.quantity * s.price), 0)
                                FROM service_usage su
                                JOIN services s ON su.service_id = s.service_id
                                WHERE su.booking_id = b.booking_id) AS total,
                           (SELECT COALESCE(SUM(p.amount), 0)
                                FROM payments p
                                WHERE p.booking_id = b.booking_id AND p.payment_status = 'Paid') AS paid
                    FROM bookings b
                    JOIN customers c ON b.customer_id = c.customer_id
                    JOIN rooms r ON b.room_id = r.room_id
                    JOIN room_types rt ON r.room_type_id = rt.room_type_id
                    WHERE b.booking_status IN ('Confirmed', 'Completed')
                ) t
                WHERE t.total - t.paid > 0.001
                ORDER BY balance DESC`),

            // 7. bookings by status
            db.query("SELECT booking_status, COUNT(*) AS total FROM bookings GROUP BY booking_status"),

            // 8. rooms by status
            db.query("SELECT status, COUNT(*) AS total FROM rooms GROUP BY status"),

            // 9. room-nights booked in the last 30 days (overlap of each stay with that window)
            db.query(`
                SELECT COALESCE(SUM(GREATEST(0,
                           DATEDIFF(LEAST(check_out, CURDATE()),
                                    GREATEST(check_in, DATE_SUB(CURDATE(), INTERVAL 30 DAY))))), 0) AS room_nights
                FROM bookings
                WHERE booking_status IN ('Confirmed', 'Completed')`),

            // 10. rooms that can be sold
            db.query("SELECT COUNT(*) AS total FROM rooms WHERE status <> 'Maintenance'"),

            // 11. money totals
            db.query(`
                SELECT COALESCE(SUM(CASE WHEN payment_status = 'Paid' THEN amount END), 0) AS revenue,
                       COALESCE(SUM(CASE WHEN payment_status = 'Refunded' THEN amount END), 0) AS refunded,
                       (SELECT COUNT(*) FROM bookings) AS total_bookings
                FROM payments`)
        ]);

        // fill months that had no payments with 0
        const months = lastMonths(6).map(function (m) {
            const found = monthly.find(function (r) { return r.month_key === m.key; });
            return { label: m.label, revenue: found ? Number(found.revenue) : 0 };
        });

        const unpaid = numbers(balances, ["total", "paid", "balance"]);
        const outstanding = unpaid.reduce(function (sum, b) { return sum + b.balance; }, 0);

        const sellable = Number(roomCount[0].total);
        const roomNights = Number(nights[0].room_nights);
        const occupancy = sellable > 0
            ? Math.min(100, Math.round((roomNights / (sellable * 30)) * 1000) / 10)
            : 0;

        res.json({
            summary: {
                revenue: Number(totals[0].revenue),
                refunded: Number(totals[0].refunded),
                month_revenue: months[months.length - 1].revenue,
                outstanding: round2(outstanding),
                outstanding_count: unpaid.length,
                total_bookings: Number(totals[0].total_bookings),
                occupancy_30d: occupancy
            },
            monthly: months,
            methods: numbers(methods, ["payments", "revenue"]),
            room_types: numbers(roomTypes, ["bookings", "nights", "booked_value"]),
            services: numbers(services, ["used", "revenue"]),
            top_customers: numbers(customers, ["bookings", "paid"]),
            outstanding: unpaid.slice(0, 10),
            booking_status: numbers(bookingStatus, ["total"]),
            room_status: numbers(roomStatus, ["total"])
        });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load the reports." });
    }
});

module.exports = router;