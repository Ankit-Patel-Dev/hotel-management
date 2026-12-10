const express = require("express");
const db = require("../config/db");
const { requireRole } = require("../middleware/auth");

const router = express.Router();

// GET /api/reviews (public: latest reviews and the average)
router.get("/", async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT r.rating, r.comment, c.name AS customer_name,
                    DATE_FORMAT(r.review_date, '%d %b %Y') AS review_date
             FROM reviews r
             JOIN customers c ON r.customer_id = c.customer_id
             WHERE r.status = 'Visible'
             ORDER BY r.review_id DESC LIMIT 6`
        );
        const [avg] = await db.query(
            "SELECT ROUND(AVG(rating), 1) AS average, COUNT(*) AS total FROM reviews WHERE status = 'Visible'"
        );
        res.json({ average: avg[0].average, total: avg[0].total, reviews: rows });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load reviews." });
    }
});

// POST /api/reviews (customer: review a completed stay)
router.post("/", requireRole("customer"), async (req, res) => {
    try {
        const bookingId = Number(req.body.booking_id);
        const rating = Number(req.body.rating);
        const comment = String(req.body.comment || "").trim().slice(0, 500);

        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            return res.status(400).json({ error: "Rating must be from 1 to 5." });
        }

        // the booking must belong to this customer
        const [b] = await db.query(
            "SELECT booking_status FROM bookings WHERE booking_id = ? AND customer_id = ?",
            [bookingId, req.session.user.id]
        );
        if (b.length === 0) return res.status(404).json({ error: "Booking not found." });
        if (b[0].booking_status !== "Completed") {
            return res.status(400).json({ error: "You can review a stay after check-out." });
        }

        // only one review per booking
        const [old] = await db.query("SELECT review_id FROM reviews WHERE booking_id = ?", [bookingId]);
        if (old.length > 0) return res.status(400).json({ error: "You have already reviewed this stay." });

        await db.query(
            "INSERT INTO reviews (booking_id, customer_id, rating, comment) VALUES (?, ?, ?, ?)",
            [bookingId, req.session.user.id, rating, comment]
        );
        res.json({ message: "Thank you for your review!" });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not save your review." });
    }
});

const staffReview = requireRole("admin", "manager");

// GET /api/reviews/all (admin, manager: every review, hidden ones too)
router.get("/all", staffReview, async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT r.review_id, r.booking_id, r.rating, r.comment, r.status,
                    DATE_FORMAT(r.review_date, '%d %b %Y') AS review_date,
                    c.name AS customer_name, rt.type_name, rm.room_number
             FROM reviews r
             JOIN customers c ON r.customer_id = c.customer_id
             JOIN bookings b ON r.booking_id = b.booking_id
             JOIN rooms rm ON b.room_id = rm.room_id
             JOIN room_types rt ON rm.room_type_id = rt.room_type_id
             ORDER BY r.review_id DESC`
        );
        const [sum] = await db.query(
            `SELECT COUNT(*) AS total,
                    ROUND(AVG(CASE WHEN status = 'Visible' THEN rating END), 1) AS average,
                    COALESCE(SUM(status = 'Hidden'), 0) AS hidden
             FROM reviews`
        );
        res.json({ total: sum[0].total, average: sum[0].average, hidden: Number(sum[0].hidden), reviews: rows });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load reviews." });
    }
});

// PUT /api/reviews/:id/status (admin, manager: hide or show a review)
router.put("/:id/status", staffReview, async (req, res) => {
    try {
        const status = req.body.status;
        if (status !== "Visible" && status !== "Hidden") {
            return res.status(400).json({ error: "Status must be Visible or Hidden." });
        }
        const [result] = await db.query("UPDATE reviews SET status = ? WHERE review_id = ?", [status, req.params.id]);
        if (result.affectedRows === 0) return res.status(404).json({ error: "Review not found." });
        res.json({ message: status === "Hidden" ? "Review hidden." : "Review is visible again." });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not update the review." });
    }
});

// DELETE /api/reviews/:id (admin only)
router.delete("/:id", requireRole("admin"), async (req, res) => {
    try {
        const [result] = await db.query("DELETE FROM reviews WHERE review_id = ?", [req.params.id]);
        if (result.affectedRows === 0) return res.status(404).json({ error: "Review not found." });
        res.json({ message: "Review deleted." });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not delete the review." });
    }
});

module.exports = router;
