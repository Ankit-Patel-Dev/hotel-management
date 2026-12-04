const express = require("express");
const db = require("../config/db");
const { requireRole } = require("../middleware/auth");

const router = express.Router();

const staffOnly = requireRole("admin", "manager", "receptionist");
const reportRoles = requireRole("admin", "manager");
// who may mark other employees (guards, cleaners...) In or Out. Same people who manage employees.
const employeeControl = requireRole("admin", "manager");

// the admin is stored in admins, manager and receptionist in employees
function staffColumn(user) {
    return user.role === "admin" ? "admin_id" : "employee_id";
}

function staffTable(user) {
    return user.role === "admin"
        ? { table: "admins", key: "admin_id" }
        : { table: "employees", key: "employee_id" };
}

// last movement first (logged_at has milliseconds, log_id breaks a tie)
const NEWEST_FIRST = "ORDER BY logged_at DESC, log_id DESC";

// ================= Staff: own In / Out toggle =================

// GET /api/access/me  (am I In or Out right now?)
router.get("/me", staffOnly, async (req, res) => {
    const user = req.session.user;
    const col = staffColumn(user);

    try {
        const [rows] = await db.query(
            `SELECT direction, DATE_FORMAT(logged_at, '%d %b %Y, %h:%i %p') AS since
             FROM access_log WHERE ${col} = ? ${NEWEST_FIRST} LIMIT 1`,
            [user.id]
        );

        res.json({
            state: rows.length ? rows[0].direction : "Out",
            since: rows.length ? rows[0].since : null
        });
    } catch (err) {
        console.error("Could not load access state:", err);
        res.status(500).json({ error: "Could not load your In/Out status." });
    }
});

// POST /api/access/me/toggle  (flip In to Out or Out to In, one new row)
router.post("/me/toggle", staffOnly, async (req, res) => {
    const user = req.session.user;
    const col = staffColumn(user);
    const who = staffTable(user);
    let conn;

    try {
        conn = await db.getConnection();
        await conn.beginTransaction();

        // lock my own row, so two quick clicks cannot both read the same state
        const [me] = await conn.query(
            `SELECT ${who.key} FROM ${who.table} WHERE ${who.key} = ? FOR UPDATE`,
            [user.id]
        );

        if (me.length === 0) {
            await conn.rollback();
            return res.status(404).json({ error: "Staff account not found." });
        }

        const [last] = await conn.query(
            `SELECT direction FROM access_log WHERE ${col} = ? ${NEWEST_FIRST} LIMIT 1`,
            [user.id]
        );

        const next = last.length && last[0].direction === "In" ? "Out" : "In";

        await conn.query(
            `INSERT INTO access_log (${col}, direction, recorded_by) VALUES (?, ?, ?)`,
            [user.id, next, user.name + " (self)"]
        );

        await conn.commit();
        res.status(201).json({ state: next });
    } catch (err) {
        if (conn) {
            try { await conn.rollback(); } catch (_) {}
        }
        console.error("Could not toggle access:", err);
        res.status(500).json({ error: "Could not save your In/Out entry." });
    } finally {
        if (conn) conn.release();
    }
});

// ================= Guests: recorded by the front desk =================

// GET /api/access/guests  (confirmed bookings and whether the guest is In or Out)
router.get("/guests", staffOnly, async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT b.booking_id, c.name AS customer_name, r.room_number,
                   DATE_FORMAT(b.check_in, '%Y-%m-%d') AS check_in,
                   DATE_FORMAT(b.check_out, '%Y-%m-%d') AS check_out,
                   (SELECT a.direction FROM access_log a
                     WHERE a.booking_id = b.booking_id
                     ORDER BY a.logged_at DESC, a.log_id DESC LIMIT 1) AS state
            FROM bookings b
            JOIN customers c ON b.customer_id = c.customer_id
            JOIN rooms r ON b.room_id = r.room_id
            WHERE b.booking_status = 'Confirmed'
            ORDER BY b.check_in, b.booking_id
        `);

        res.json(rows.map(function (row) {
            return { ...row, state: row.state || "Out" };
        }));
    } catch (err) {
        console.error("Could not load guests:", err);
        res.status(500).json({ error: "Could not load guests." });
    }
});

// POST /api/access/guest  (front desk marks a guest In or Out)
router.post("/guest", staffOnly, async (req, res) => {
    const bookingId = Number.parseInt(req.body.booking_id, 10);
    const direction = String(req.body.direction || "");

    if (!Number.isSafeInteger(bookingId) || bookingId <= 0) {
        return res.status(400).json({ error: "Choose a valid booking." });
    }

    if (direction !== "In" && direction !== "Out") {
        return res.status(400).json({ error: "Direction must be In or Out." });
    }

    let conn;

    try {
        conn = await db.getConnection();
        await conn.beginTransaction();

        // lock the booking so the same guest cannot be marked twice at once
        const [bookings] = await conn.query(
            "SELECT customer_id, booking_status FROM bookings WHERE booking_id = ? FOR UPDATE",
            [bookingId]
        );

        if (bookings.length === 0) {
            await conn.rollback();
            return res.status(404).json({ error: "Booking not found." });
        }

        if (bookings[0].booking_status !== "Confirmed") {
            await conn.rollback();
            return res.status(400).json({ error: "Only confirmed bookings can be logged." });
        }

        const [last] = await conn.query(
            `SELECT direction FROM access_log WHERE booking_id = ? AND customer_id IS NOT NULL ${NEWEST_FIRST} LIMIT 1`,
            [bookingId]
        );

        const inside = last.length > 0 && last[0].direction === "In";

        if (direction === "In" && inside) {
            await conn.rollback();
            return res.status(400).json({ error: "This guest is already marked In." });
        }

        if (direction === "Out" && !inside) {
            await conn.rollback();
            return res.status(400).json({ error: "This guest is not marked In." });
        }

        const user = req.session.user;

        await conn.query(
            `INSERT INTO access_log (customer_id, booking_id, direction, recorded_by)
             VALUES (?, ?, ?, ?)`,
            [bookings[0].customer_id, bookingId, direction, user.name + " (" + user.role + ")"]
        );

        await conn.commit();
        res.status(201).json({ message: "Guest marked " + direction + ".", state: direction });
    } catch (err) {
        if (conn) {
            try { await conn.rollback(); } catch (_) {}
        }
        console.error("Could not log guest movement:", err);
        res.status(500).json({ error: "Could not save the entry." });
    } finally {
        if (conn) conn.release();
    }
});

// ================= Employees without a login (guards, cleaners...) =================
// admin and manager press In / Out for them (testing stand-in for card or fingerprint scan)

// GET /api/access/employees  (active employees and whether each is In or Out)
router.get("/employees", employeeControl, async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT e.employee_id, e.name, e.designation, e.department,
                   (SELECT a.direction FROM access_log a
                     WHERE a.employee_id = e.employee_id
                     ORDER BY a.logged_at DESC, a.log_id DESC LIMIT 1) AS state
            FROM employees e
            WHERE e.status = 'Active'
            ORDER BY e.name
        `);

        res.json(rows.map(function (row) {
            return { ...row, state: row.state || "Out" };
        }));
    } catch (err) {
        console.error("Could not load employee movement:", err);
        res.status(500).json({ error: "Could not load employees." });
    }
});

// POST /api/access/employee  (mark one employee In or Out)
router.post("/employee", employeeControl, async (req, res) => {
    const employeeId = Number.parseInt(req.body.employee_id, 10);
    const direction = String(req.body.direction || "");

    if (!Number.isSafeInteger(employeeId) || employeeId <= 0) {
        return res.status(400).json({ error: "Choose a valid employee." });
    }

    if (direction !== "In" && direction !== "Out") {
        return res.status(400).json({ error: "Direction must be In or Out." });
    }

    let conn;

    try {
        conn = await db.getConnection();
        await conn.beginTransaction();

        // lock the employee row, so two quick clicks cannot both read the same state
        const [found] = await conn.query(
            "SELECT status, designation FROM employees WHERE employee_id = ? FOR UPDATE",
            [employeeId]
        );

        if (found.length === 0) {
            await conn.rollback();
            return res.status(404).json({ error: "Employee not found." });
        }

        if (found[0].status !== "Active") {
            await conn.rollback();
            return res.status(400).json({ error: "This employee is terminated." });
        }

        // same rule as the Employees tab: only an admin handles a Manager
        if (found[0].designation === "Manager" && req.session.user.role !== "admin") {
            await conn.rollback();
            return res.status(403).json({ error: "Only an admin can mark a Manager." });
        }

        const [last] = await conn.query(
            `SELECT direction FROM access_log WHERE employee_id = ? ${NEWEST_FIRST} LIMIT 1`,
            [employeeId]
        );

        const inside = last.length > 0 && last[0].direction === "In";

        if (direction === "In" && inside) {
            await conn.rollback();
            return res.status(400).json({ error: "This employee is already marked In." });
        }

        if (direction === "Out" && !inside) {
            await conn.rollback();
            return res.status(400).json({ error: "This employee is not marked In." });
        }

        const user = req.session.user;

        await conn.query(
            "INSERT INTO access_log (employee_id, direction, recorded_by) VALUES (?, ?, ?)",
            [employeeId, direction, user.name + " (" + user.role + ")"]
        );

        await conn.commit();
        res.status(201).json({ message: "Employee marked " + direction + ".", state: direction });
    } catch (err) {
        if (conn) {
            try { await conn.rollback(); } catch (_) {}
        }
        console.error("Could not log employee movement:", err);
        res.status(500).json({ error: "Could not save the entry." });
    } finally {
        if (conn) conn.release();
    }
});

// ================= Report (admin and manager) =================

// accepts 2026-12-04T10:30 (datetime-local) or 2026-12-04; returns "YYYY-MM-DD HH:MM:SS"
function toDateTime(value, isEnd) {
    const text = String(value || "").trim();
    let m = text.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})$/);
    if (m) return m[1] + " " + m[2] + (isEnd ? ":59.999" : ":00");

    m = text.match(/^(\d{4}-\d{2}-\d{2})$/);
    if (m) return m[1] + (isEnd ? " 23:59:59.999" : " 00:00:00");

    return null;
}

// GET /api/access/report?q=&type=all|guest|staff&from=&to=&limit=&offset=
// returns { rows, total, limit, offset } so the page can show 1-50, 51-100, ...
router.get("/report", reportRoles, async (req, res) => {
    const where = [];
    const values = [];

    const type = String(req.query.type || "all");
    if (type === "guest") where.push("a.customer_id IS NOT NULL");
    if (type === "staff") where.push("a.customer_id IS NULL");

    const from = toDateTime(req.query.from, false);
    const to = toDateTime(req.query.to, true);
    if (from) { where.push("a.logged_at >= ?"); values.push(from); }
    if (to) { where.push("a.logged_at <= ?"); values.push(to); }

    // search: name, room, booking number, or who recorded it
    const q = String(req.query.q || "").trim().slice(0, 60);
    if (q) {
        const like = "%" + q.replace(/[\\%_]/g, "\\$&") + "%";
        where.push(`(COALESCE(c.name, e.name, ad.name) LIKE ?
                  OR r.room_number LIKE ?
                  OR CAST(a.booking_id AS CHAR) LIKE ?
                  OR a.recorded_by LIKE ?)`);
        values.push(like, like, like, like);
    }

    // "all" means the Select all button wants every filtered row
    const rawLimit = String(req.query.limit || "50");
    const limit = rawLimit === "all"
        ? 5000
        : Math.min(Math.max(parseInt(rawLimit, 10) || 50, 1), 5000);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);

    const joins = `
            FROM access_log a
            LEFT JOIN customers c ON a.customer_id = c.customer_id
            LEFT JOIN employees e ON a.employee_id = e.employee_id
            LEFT JOIN admins ad ON a.admin_id = ad.admin_id
            LEFT JOIN bookings b ON a.booking_id = b.booking_id
            LEFT JOIN rooms r ON b.room_id = r.room_id`;
    const whereSql = where.length ? "WHERE " + where.join(" AND ") : "";

    try {
        const [countRows] = await db.query(
            `SELECT COUNT(*) AS total ${joins} ${whereSql}`,
            values
        );

        const [rows] = await db.query(`
            SELECT a.log_id, a.direction, a.booking_id, a.recorded_by,
                   DATE_FORMAT(a.logged_at, '%d %b %Y') AS date_text,
                   DATE_FORMAT(a.logged_at, '%h:%i:%s %p') AS time_text,
                   CASE WHEN a.customer_id IS NOT NULL THEN 'Guest'
                        WHEN a.employee_id IS NOT NULL THEN 'Staff'
                        ELSE 'Admin' END AS person_type,
                   COALESCE(c.name, e.name, ad.name) AS person_name,
                   e.designation, r.room_number,
                   DATE_FORMAT(b.check_in, '%d %b %Y') AS check_in,
                   DATE_FORMAT(b.check_out, '%d %b %Y') AS check_out
            ${joins}
            ${whereSql}
            ORDER BY a.logged_at DESC, a.log_id DESC
            LIMIT ? OFFSET ?
        `, values.concat([limit, offset]));

        res.json({
            rows: rows,
            total: countRows[0].total,
            limit: limit,
            offset: offset
        });
    } catch (err) {
        console.error("Could not load access report:", err);
        res.status(500).json({ error: "Could not load the movement report." });
    }
});

module.exports = router;
