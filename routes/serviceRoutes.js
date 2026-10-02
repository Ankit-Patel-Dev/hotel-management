const express = require("express");
const db = require("../config/db");
const { requireRole } = require("../middleware/auth");

const router = express.Router();
const staffOnly = requireRole("admin", "manager", "receptionist");
const manageOnly = requireRole("admin", "manager");

// GET /api/services  (public: only available services)
router.get("/", async (req, res) => {
    try {
        const [rows] = await db.query(
            "SELECT service_id, service_name, price, description FROM services WHERE status = 'Available' ORDER BY price"
        );
        res.json(rows);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load services." });
    }
});

// GET /api/services/all  (staff: includes unavailable ones)
router.get("/all", staffOnly, async (req, res) => {
    try {
        const [rows] = await db.query("SELECT * FROM services ORDER BY service_id");
        res.json(rows);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load services." });
    }
});

// GET /api/services/usage/my  (customer: own service history)
router.get("/usage/my", requireRole("customer"), async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT su.usage_id, su.booking_id, s.service_name, su.quantity, s.price,
                    su.quantity * s.price AS cost,
                    DATE_FORMAT(su.usage_date, '%d %b %Y, %h:%i %p') AS usage_date
             FROM service_usage su
             JOIN services s ON su.service_id = s.service_id
             JOIN bookings b ON su.booking_id = b.booking_id
             WHERE b.customer_id = ?
             ORDER BY su.usage_id DESC`,
            [req.session.user.id]
        );
        res.json(rows);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load your services." });
    }
});

// GET /api/services/usage  (staff: all service usage)
router.get("/usage", staffOnly, async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT su.usage_id, su.booking_id, c.name AS customer_name, s.service_name,
                    su.quantity, su.quantity * s.price AS cost,
                    DATE_FORMAT(su.usage_date, '%d %b %Y, %h:%i %p') AS usage_date
             FROM service_usage su
             JOIN services s ON su.service_id = s.service_id
             JOIN bookings b ON su.booking_id = b.booking_id
             JOIN customers c ON b.customer_id = c.customer_id
             ORDER BY su.usage_id DESC`
        );
        res.json(rows);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load service usage." });
    }
});

// shared by guest requests and staff entries
// customerId is given only for guests, so they can use their own bookings only
async function addUsage(bookingId, serviceId, quantity, customerId) {
    if (!bookingId) return { status: 400, body: { error: "Choose a booking." } };
    if (!serviceId) return { status: 400, body: { error: "Choose a service." } };
    if (!(quantity >= 1 && quantity <= 10)) {
        return { status: 400, body: { error: "Quantity must be between 1 and 10." } };
    }

    const [bookings] = await db.query(
        "SELECT customer_id, booking_status, check_out >= CURDATE() AS current FROM bookings WHERE booking_id = ?",
        [bookingId]
    );
    if (bookings.length === 0 || (customerId && bookings[0].customer_id !== customerId)) {
        return { status: 404, body: { error: "Booking not found." } };
    }
    if (bookings[0].booking_status !== "Confirmed") {
        return { status: 400, body: { error: "Services can be added only to confirmed bookings." } };
    }
    if (!Number(bookings[0].current)) {
        return { status: 400, body: { error: "This stay has already ended." } };
    }

    const [services] = await db.query(
        "SELECT service_name FROM services WHERE service_id = ? AND status = 'Available'",
        [serviceId]
    );
    if (services.length === 0) {
        return { status: 400, body: { error: "This service is not available." } };
    }

    await db.query(
        "INSERT INTO service_usage (booking_id, service_id, quantity) VALUES (?, ?, ?)",
        [bookingId, serviceId, quantity]
    );
    return { status: 201, body: { message: services[0].service_name + " added to booking #" + bookingId + "." } };
}

// POST /api/services/request  (customer)
router.post("/request", requireRole("customer"), async (req, res) => {
    try {
        const result = await addUsage(
            parseInt(req.body.booking_id),
            parseInt(req.body.service_id),
            parseInt(req.body.quantity) || 1,
            req.session.user.id
        );
        res.status(result.status).json(result.body);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not add the service." });
    }
});

// POST /api/services/add  (staff)
router.post("/add", staffOnly, async (req, res) => {
    try {
        const result = await addUsage(
            parseInt(req.body.booking_id),
            parseInt(req.body.service_id),
            parseInt(req.body.quantity) || 1,
            null
        );
        res.status(result.status).json(result.body);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not add the service." });
    }
});

// ---------- catalog CRUD (admin and manager) ----------

// checks name, price and status, returns an error text or null
function checkService(body) {
    if (String(body.service_name || "").trim().length < 2) return "Enter a service name.";
    if (!(Number(body.price) >= 0)) return "Enter a valid price.";
    if (body.status && !["Available", "Unavailable"].includes(body.status)) return "Invalid status.";
    return null;
}

// POST /api/services
router.post("/", manageOnly, async (req, res) => {
    const message = checkService(req.body);
    if (message) return res.status(400).json({ error: message });

    try {
        await db.query(
            "INSERT INTO services (service_name, price, description, status) VALUES (?, ?, ?, ?)",
            [req.body.service_name.trim(), Number(req.body.price), req.body.description || null, req.body.status || "Available"]
        );
        res.status(201).json({ message: "Service added." });
    } catch (err) {
        if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "A service with this name already exists." });
        }
        console.log(err);
        res.status(500).json({ error: "Could not add the service." });
    }
});

// PUT /api/services/:id
router.put("/:id", manageOnly, async (req, res) => {
    const message = checkService(req.body);
    if (message) return res.status(400).json({ error: message });

    try {
        const [result] = await db.query(
            "UPDATE services SET service_name = ?, price = ?, description = ?, status = ? WHERE service_id = ?",
            [req.body.service_name.trim(), Number(req.body.price), req.body.description || null, req.body.status || "Available", req.params.id]
        );
        if (result.affectedRows === 0) return res.status(404).json({ error: "Service not found." });
        res.json({ message: "Service updated." });
    } catch (err) {
        if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "A service with this name already exists." });
        }
        console.log(err);
        res.status(500).json({ error: "Could not update the service." });
    }
});

// DELETE /api/services/:id  (used services are marked Unavailable instead)
router.delete("/:id", manageOnly, async (req, res) => {
    try {
        const [used] = await db.query(
            "SELECT COUNT(*) AS total FROM service_usage WHERE service_id = ?",
            [req.params.id]
        );

        if (used[0].total > 0) {
            await db.query("UPDATE services SET status = 'Unavailable' WHERE service_id = ?", [req.params.id]);
            return res.json({ message: "This service is on past bills, so it was marked Unavailable instead of deleted." });
        }

        const [result] = await db.query("DELETE FROM services WHERE service_id = ?", [req.params.id]);
        if (result.affectedRows === 0) return res.status(404).json({ error: "Service not found." });
        res.json({ message: "Service deleted." });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not delete the service." });
    }
});

module.exports = router;