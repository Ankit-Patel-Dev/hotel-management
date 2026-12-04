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

// accepts 2026-12-04T10:30 (datetime-local) or 2026-12-04; returns "YYYY-MM-DD HH:MM:SS"
function toDateTime(value, isEnd) {
    const text = String(value || "").trim();
    let m = text.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})$/);
    if (m) return m[1] + " " + m[2] + (isEnd ? ":59.999" : ":00");

    m = text.match(/^(\d{4}-\d{2}-\d{2})$/);
    if (m) return m[1] + (isEnd ? " 23:59:59.999" : " 00:00:00");

    return null;
}

// every month between the two dates, oldest first (capped so a huge range
// cannot build a giant chart). No dates means the last 6 months, as before.
function monthList(from, to) {
    const end = to ? new Date(to.slice(0, 10) + "T00:00:00") : new Date();
    let start = from
        ? new Date(from.slice(0, 10) + "T00:00:00")
        : new Date(end.getFullYear(), end.getMonth() - 5, 1);

    const floor = new Date(end.getFullYear(), end.getMonth() - 35, 1);
    if (start < floor) start = floor;

    const list = [];
    const cur = new Date(start.getFullYear(), start.getMonth(), 1);
    const last = new Date(end.getFullYear(), end.getMonth(), 1);

    for (let i = 0; cur <= last && i < 60; i++) {
        list.push({
            key: cur.getFullYear() + "-" + String(cur.getMonth() + 1).padStart(2, "0"),
            label: cur.toLocaleString("en-US", { month: "short", year: "numeric" })
        });
        cur.setMonth(cur.getMonth() + 1);
    }
    return list;
}

// days in the chosen window (30 when nothing is chosen), for the occupancy card
function rangeDays(from, to) {
    if (!from) return 30;
    const start = new Date(from.slice(0, 10) + "T00:00:00");
    const end = to ? new Date(to.slice(0, 10) + "T00:00:00") : new Date();
    const days = Math.round((end - start) / 86400000) + 1;
    return days > 0 ? days : 1;
}

// GET /api/reports?from=&to=  (admin and manager only)
router.get("/", requireRole("admin", "manager"), async (req, res) => {
    const from = toDateTime(req.query.from, false);
    const to = toDateTime(req.query.to, true);

    // payments are filtered by payment_date, bookings by booking_date,
    // service usage by usage_date — the window is only added when given
    const payWin = [];
    const payVals = [];
    if (from) { payWin.push("payment_date >= ?"); payVals.push(from); }
    if (to) { payWin.push("payment_date <= ?"); payVals.push(to); }
    const payWhere = payWin.length ? " AND " + payWin.join(" AND ") : "";

    const bookWin = [];
    const bookVals = [];
    if (from) { bookWin.push("b.booking_date >= ?"); bookVals.push(from); }
    if (to) { bookWin.push("b.booking_date <= ?"); bookVals.push(to); }
    const bookWhere = bookWin.length ? " AND " + bookWin.join(" AND ") : "";

    const useWin = [];
    const useVals = [];
    if (from) { useWin.push("su.usage_date >= ?"); useVals.push(from); }
    if (to) { useWin.push("su.usage_date <= ?"); useVals.push(to); }
    const useWhere = useWin.length ? " AND " + useWin.join(" AND ") : "";

    try {
        const [
            [monthly], [methods], [roomTypes], [services], [customers],
            [balances], [bookingStatus], [roomStatus], [nights], [roomCount], [totals]
        ] = await Promise.all([

            // 1. revenue per month (paid payments only)
            db.query(`
                SELECT DATE_FORMAT(payment_date, '%Y-%m') AS month_key, SUM(amount) AS revenue
                FROM payments
                WHERE payment_status = 'Paid'${payWhere}
                GROUP BY month_key
                ORDER BY month_key`, payVals),

            // 2. revenue by payment method
            db.query(`
                SELECT payment_method, COUNT(*) AS payments, SUM(amount) AS revenue
                FROM payments
                WHERE payment_status = 'Paid'${payWhere}
                GROUP BY payment_method
                ORDER BY revenue DESC`, payVals),

            // 3. room type performance (LEFT JOIN keeps types with no bookings)
            db.query(`
                SELECT rt.type_name,
                       COUNT(b.booking_id) AS bookings,
                       COALESCE(SUM(DATEDIFF(b.check_out, b.check_in)), 0) AS nights,
                       COALESCE(SUM(DATEDIFF(b.check_out, b.check_in) * rt.price_per_night), 0) AS booked_value
                FROM room_types rt
                LEFT JOIN rooms r ON r.room_type_id = rt.room_type_id
                LEFT JOIN bookings b ON b.room_id = r.room_id
                     AND b.booking_status IN ('Confirmed', 'Completed')${bookWhere}
                GROUP BY rt.room_type_id
                ORDER BY bookings DESC, rt.type_name`, bookVals),

            // 4. services by revenue
            db.query(`
                SELECT s.service_name,
                       COALESCE(SUM(su.quantity), 0) AS used,
                       COALESCE(SUM(su.quantity * s.price), 0) AS revenue
                FROM services s
                LEFT JOIN service_usage su ON su.service_id = s.service_id${useWhere}
                GROUP BY s.service_id
                ORDER BY revenue DESC, s.service_name`, useVals),

            // 5. top customers by amount paid
            db.query(`
                SELECT c.customer_id, c.name,
                       COUNT(DISTINCT b.booking_id) AS bookings,
                       COALESCE(SUM(CASE WHEN p.payment_status = 'Paid' THEN p.amount END), 0) AS paid
                FROM customers c
                JOIN bookings b ON b.customer_id = c.customer_id AND b.booking_status <> 'Cancelled'${bookWhere}
                LEFT JOIN payments p ON p.booking_id = b.booking_id
                GROUP BY c.customer_id, c.name
                ORDER BY paid DESC, bookings DESC
                LIMIT 5`, bookVals),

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
                    WHERE b.booking_status IN ('Confirmed', 'Completed')${bookWhere}
                ) t
                WHERE t.total - t.paid > 0.001
                ORDER BY balance DESC`, bookVals),

            // 7. bookings by status
            db.query(
                `SELECT b.booking_status, COUNT(*) AS total
                 FROM bookings b WHERE 1=1${bookWhere}
                 GROUP BY b.booking_status`, bookVals),

            // 8. rooms by status (a snapshot of right now, no date window)
            db.query("SELECT status, COUNT(*) AS total FROM rooms GROUP BY status"),

            // 9. room-nights booked inside the chosen window
            db.query(`
                SELECT COALESCE(SUM(GREATEST(0,
                           DATEDIFF(LEAST(b.check_out, COALESCE(?, CURDATE())),
                                    GREATEST(b.check_in, COALESCE(?, DATE_SUB(CURDATE(), INTERVAL 30 DAY)))))), 0) AS room_nights
                FROM bookings b
                WHERE b.booking_status IN ('Confirmed', 'Completed')`,
                [to ? to.slice(0, 10) : null, from ? from.slice(0, 10) : null]),

            // 10. rooms that can be sold
            db.query("SELECT COUNT(*) AS total FROM rooms WHERE status <> 'Maintenance'"),

            // 11. money totals
            db.query(`
                SELECT COALESCE((SELECT SUM(amount) FROM payments
                                 WHERE payment_status = 'Paid'${payWhere}), 0) AS revenue,
                       COALESCE((SELECT SUM(amount) FROM payments
                                 WHERE payment_status = 'Refunded'${payWhere}), 0) AS refunded,
                       (SELECT COUNT(*) FROM bookings b WHERE 1=1${bookWhere}) AS total_bookings`,
                payVals.concat(payVals, bookVals))
        ]);

        // fill months with no payments with 0, across the chosen window
        const months = monthList(from, to).map(function (m) {
            const found = monthly.find(function (r) { return r.month_key === m.key; });
            return { label: m.label, revenue: found ? Number(found.revenue) : 0 };
        });

        const unpaid = numbers(balances, ["total", "paid", "balance"]);
        const outstanding = unpaid.reduce(function (sum, b) { return sum + b.balance; }, 0);

        const sellable = Number(roomCount[0].total);
        const roomNights = Number(nights[0].room_nights);
        const days = rangeDays(from, to);
        const occupancy = sellable > 0
            ? Math.min(100, Math.round((roomNights / (sellable * days)) * 1000) / 10)
            : 0;

        res.json({
            range: { from: from, to: to, days: days },
            summary: {
                revenue: Number(totals[0].revenue),
                refunded: Number(totals[0].refunded),
                month_revenue: months.length ? months[months.length - 1].revenue : 0,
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