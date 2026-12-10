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
             ORDER BY r.review_id DESC LIMIT 6`
        );
        const [avg] = await db.query("SELECT ROUND(AVG(rating), 1) AS average, COUNT(*) AS total FROM reviews");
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

module.exports = router;
