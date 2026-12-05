const express = require("express");
const db = require("../config/db");
const { requireRole } = require("../middleware/auth");

const router = express.Router();

// the report is for admin and manager only
const reportRoles = requireRole("admin", "manager");

// accepts 2026-12-04, 2026-12-04T10:30 or 2026-12-04 10:30:45 and returns a
// DATETIME string, because the report filters on date AND time:
// - with a time, that exact moment is used
// - with only a date: from -> 00:00:00, to -> 23:59:59 (the whole day)
function toDateTime(value, isEnd) {
    const m = String(value || "")
        .trim()
        .match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2})?))?/);
    if (!m) return null;
    if (m[2]) return m[1] + " " + (m[2].length === 5 ? m[2] + ":00" : m[2]);
    return m[1] + (isEnd ? " 23:59:59" : " 00:00:00");
}

// One row per action a staff member actually performed.
// The stamp (checked_in_at / checked_out_at) and the name of the staff member
// who did it are written by PUT /api/bookings/:id/checkin and /checkout, so a
// row exists only when somebody really pressed the button - a booking that has
// not been checked in yet has no IN row, and one still in house has no OUT row.
// event_id is unique per event: booking 7 gives 14 (IN) and 15 (OUT).
const EVENTS = `
    (
        SELECT b.booking_id * 2 AS event_id, 'In' AS direction,
               b.checked_in_at AS event_date, b.checked_in_by AS acted_by,
               b.booking_id, c.name AS customer_name, r.room_number,
               b.check_in, b.check_out, b.booking_date, b.booking_status,
               b.checked_in_at, b.checked_out_at
        FROM bookings b
        JOIN customers c ON b.customer_id = c.customer_id
        JOIN rooms r ON b.room_id = r.room_id
        WHERE b.checked_in_at IS NOT NULL
        UNION ALL
        SELECT b.booking_id * 2 + 1 AS event_id, 'Out' AS direction,
               b.checked_out_at AS event_date, b.checked_out_by AS acted_by,
               b.booking_id, c.name AS customer_name, r.room_number,
               b.check_in, b.check_out, b.booking_date, b.booking_status,
               b.checked_in_at, b.checked_out_at
        FROM bookings b
        JOIN customers c ON b.customer_id = c.customer_id
        JOIN rooms r ON b.room_id = r.room_id
        WHERE b.checked_out_at IS NOT NULL
    ) ev`;

// GET /api/movement/report?from=&to=&type=&search=&limit=&offset=
router.get("/report", requireRole("admin", "manager"), async (req, res) => {
    try {
        const from = toDateTime(req.query.from, false);
        const to = toDateTime(req.query.to, true);
        const type = ["all", "in", "out"].includes(String(req.query.type || "all"))
            ? String(req.query.type || "all")
            : "all";
        // the page sends ?q=, older links used ?search= - accept either
        const search = String(req.query.q || req.query.search || "").trim();
        // "all" means every matching row (Select all / Print selected)
        const rawLimit = String(req.query.limit || "50");
        const limit =
            rawLimit === "all"
                ? 5000
                : Math.min(Math.max(parseInt(rawLimit, 10) || 50, 1), 5000);
        const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);

        // same clause for the page and the totals, so they always agree
        const where = [];
        const vals = [];
        if (type === "in") where.push("ev.direction = 'In'");
        if (type === "out") where.push("ev.direction = 'Out'");
        if (from) {
            where.push("ev.event_date >= ?");
            vals.push(from);
        }
        if (to) {
            where.push("ev.event_date <= ?");
            vals.push(to);
        }
        if (search) {
            where.push("(ev.customer_name LIKE ? OR ev.room_number LIKE ? OR ev.booking_id LIKE ? OR ev.acted_by LIKE ?)");
            const like = "%" + search + "%";
            vals.push(like, like, like, like);
        }
        const whereSql = where.length ? " WHERE " + where.join(" AND ") : "";

        const [rows] = await db.query(
            `SELECT ev.event_id, ev.direction,
                    DATE_FORMAT(ev.event_date, '%d %b %Y') AS date_text,
                    DATE_FORMAT(ev.event_date, '%h:%i:%s %p') AS time_text,
                    ev.acted_by, ev.customer_name, ev.room_number, ev.booking_id,
                    DATE_FORMAT(ev.check_in, '%d %b %Y') AS check_in,
                    DATE_FORMAT(ev.check_out, '%d %b %Y') AS check_out,
                    DATE_FORMAT(ev.checked_in_at, '%d %b %Y') AS actual_in,
                    DATE_FORMAT(ev.checked_out_at, '%d %b %Y') AS actual_out,
                    DATE_FORMAT(ev.booking_date, '%d %b %Y') AS booked_on,
                    ev.booking_status
             FROM ${EVENTS}${whereSql}
             ORDER BY ev.event_date DESC, ev.event_id DESC
             LIMIT ? OFFSET ?`,
            vals.concat([limit, offset])
        );

        const [[{ total }]] = await db.query(
            `SELECT COUNT(*) AS total FROM ${EVENTS}${whereSql}`,
            vals
        );

        // "17 check-ins and 12 check-outs between 1 Dec 2026 and 4 Dec 2026"
        let range = null;
        if (from || to) {
            const counts = { In: 0, Out: 0 };
            const [cr] = await db.query(
                `SELECT ev.direction, COUNT(*) AS n FROM ${EVENTS}${whereSql} GROUP BY ev.direction`,
                vals
            );
            cr.forEach((r) => (counts[r.direction] = Number(r.n)));
            range = {
                from: from,
                to: to,
                in: counts.In,
                out: counts.Out
            };
        }

        res.json({ rows, total, limit, offset, range });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load the movement report." });
    }
});

module.exports = router;
