const express = require("express");
const crypto = require("crypto");
const db = require("../config/db");
const Razorpay = require("razorpay");
const { requireRole } = require("../middleware/auth");

const router = express.Router();

// Razorpay client
if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    throw new Error("Razorpay API credentials are missing from .env");
}

const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
});

const staffOnly = requireRole("admin", "manager", "receptionist");
const methods = ["Cash", "UPI", "Card"];

// Common bill query
const BILL_SQL = `
    SELECT b.booking_id, b.booking_status,
           c.name AS customer_name,
           rt.type_name, r.room_number,
           DATE_FORMAT(b.check_in, '%Y-%m-%d') AS check_in,
           DATE_FORMAT(b.check_out, '%Y-%m-%d') AS check_out,
           DATEDIFF(b.check_out, b.check_in) AS nights,
           DATEDIFF(b.check_out, b.check_in) * rt.price_per_night AS room_charge,
           (
               SELECT COALESCE(SUM(su.quantity * s.price), 0)
               FROM service_usage su
               JOIN services s ON su.service_id = s.service_id
               WHERE su.booking_id = b.booking_id
           ) AS services_total,
           (
               SELECT COALESCE(SUM(p.amount), 0)
               FROM payments p
               WHERE p.booking_id = b.booking_id
                 AND p.payment_status = 'Paid'
           ) AS paid
    FROM bookings b
    JOIN customers c ON b.customer_id = c.customer_id
    JOIN rooms r ON b.room_id = r.room_id
    JOIN room_types rt ON r.room_type_id = rt.room_type_id
`;

function round(n) {
    return Math.round(n * 100) / 100;
}

function withTotals(row) {
    const room = Number(row.room_charge);
    const services = Number(row.services_total);
    const paid = Number(row.paid);

    return {
        ...row,
        room_charge: room,
        services_total: services,
        paid,
        total: round(room + services),
        balance: round(room + services - paid)
    };
}

async function getBill(conn, bookingId) {
    const [rows] = await conn.query(
        BILL_SQL + " WHERE b.booking_id = ?",
        [bookingId]
    );

    return rows.length ? withTotals(rows[0]) : null;
}

// ==================================================
// RAZORPAY: CREATE ORDER
// POST /api/payments/razorpay/order
// ==================================================

router.post(
    "/razorpay/order",
    requireRole("customer"),
    async (req, res) => {
        const bookingId = Number.parseInt(req.body.booking_id, 10);

        if (!Number.isSafeInteger(bookingId) || bookingId <= 0) {
            return res.status(400).json({
                error: "Choose a valid booking."
            });
        }

        let conn;

        try {
            conn = await db.getConnection();
            await conn.beginTransaction();

            const [bookings] = await conn.query(
                `SELECT booking_id, booking_status
                 FROM bookings
                 WHERE booking_id = ? AND customer_id = ?
                 FOR UPDATE`,
                [bookingId, req.session.user.id]
            );

            if (bookings.length === 0) {
                await conn.rollback();
                return res.status(404).json({
                    error: "Booking not found."
                });
            }

            if (
                !["Confirmed", "Completed"].includes(
                    bookings[0].booking_status
                )
            ) {
                await conn.rollback();
                return res.status(400).json({
                    error: "Only confirmed or completed bookings can be paid."
                });
            }

            const bill = await getBill(conn, bookingId);

            if (!bill || !Number.isFinite(bill.balance) || bill.balance <= 0) {
                await conn.rollback();
                return res.status(400).json({
                    error: "No outstanding balance remains."
                });
            }

            const amountPaise = Math.round(bill.balance * 100);

            if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
                await conn.rollback();
                return res.status(400).json({
                    error: "Invalid payment amount."
                });
            }

            const order = await razorpay.orders.create({
                amount: amountPaise,
                currency: "INR",
                receipt: `booking_${bookingId}_${Date.now()}`
            });

            await conn.commit();

            return res.status(201).json({
                order_id: order.id,
                amount: order.amount,
                currency: order.currency,
                key_id: process.env.RAZORPAY_KEY_ID,
                booking_id: bookingId
            });
        } catch (err) {
            if (conn) {
                try {
                    await conn.rollback();
                } catch (_) {}
            }

            console.error("Razorpay order creation failed:", err);

            return res.status(500).json({
                error: "Could not create the online payment order."
            });
        } finally {
            if (conn) conn.release();
        }
    }
);

// ==================================================
// STAFF: VIEW BILLS
// GET /api/payments/bills
// ==================================================

router.get("/bills", staffOnly, async (req, res) => {
    try {
        const [rows] = await db.query(
            BILL_SQL +
            " WHERE b.booking_status IN ('Confirmed', 'Completed')" +
            " ORDER BY b.booking_id DESC"
        );

        return res.json(rows.map(withTotals));
    } catch (err) {
        console.error("Could not load bills:", err);

        return res.status(500).json({
            error: "Could not load bills."
        });
    }
});

// ==================================================
// STAFF: VIEW ALL PAYMENTS
// GET /api/payments
// ==================================================

router.get("/", staffOnly, async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT p.payment_id, p.booking_id, p.amount,
                   p.payment_method, p.payment_status,
                   DATE_FORMAT(
                       p.payment_date,
                       '%d %b %Y, %h:%i %p'
                   ) AS payment_date,
                   c.name AS customer_name
            FROM payments p
            JOIN bookings b ON p.booking_id = b.booking_id
            JOIN customers c ON b.customer_id = c.customer_id
            ORDER BY p.payment_id DESC
        `);

        return res.json(rows);
    } catch (err) {
        console.error("Could not load payments:", err);

        return res.status(500).json({
            error: "Could not load payments."
        });
    }
});

// ==================================================
// CUSTOMER: VIEW OWN BILLS
// GET /api/payments/my-bills
// ==================================================

router.get("/my-bills", requireRole("customer"), async (req, res) => {
    try {
        const [rows] = await db.query(
            BILL_SQL +
            " WHERE b.customer_id = ?" +
            " AND b.booking_status IN ('Confirmed', 'Completed')" +
            " ORDER BY b.booking_id DESC",
            [req.session.user.id]
        );

        return res.json(rows.map(withTotals));
    } catch (err) {
        console.error("Could not load customer bills:", err);

        return res.status(500).json({
            error: "Could not load your bills."
        });
    }
});

// ==================================================
// CUSTOMER: VIEW PAYMENT HISTORY
// GET /api/payments/my
// ==================================================

router.get("/my", requireRole("customer"), async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT p.payment_id, p.booking_id, p.amount,
                    p.payment_method, p.payment_status,
                    DATE_FORMAT(
                        p.payment_date,
                        '%d %b %Y, %h:%i %p'
                    ) AS payment_date
             FROM payments p
             JOIN bookings b ON p.booking_id = b.booking_id
             WHERE b.customer_id = ?
             ORDER BY p.payment_id DESC`,
            [req.session.user.id]
        );

        return res.json(rows);
    } catch (err) {
        console.error("Could not load customer payments:", err);

        return res.status(500).json({
            error: "Could not load your payments."
        });
    }
});

// ==================================================
// STAFF: RECORD CASH, UPI OR CARD PAYMENT
// POST /api/payments
// ==================================================

router.post("/", staffOnly, async (req, res) => {
    const bookingId = Number.parseInt(req.body.booking_id, 10);
    const amount = round(Number(req.body.amount));
    const method = String(req.body.method || "");

    if (!Number.isSafeInteger(bookingId) || bookingId <= 0) {
        return res.status(400).json({
            error: "Choose a valid booking."
        });
    }

    if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({
            error: "Enter a valid amount."
        });
    }

    if (!methods.includes(method)) {
        return res.status(400).json({
            error: "Choose Cash, UPI or Card."
        });
    }

    let conn;

    try {
        conn = await db.getConnection();
        await conn.beginTransaction();

        const [locked] = await conn.query(
            "SELECT booking_status FROM bookings WHERE booking_id = ? FOR UPDATE",
            [bookingId]
        );

        if (locked.length === 0) {
            await conn.rollback();
            return res.status(404).json({
                error: "Booking not found."
            });
        }

        const status = locked[0].booking_status;

        if (status === "Pending") {
            await conn.rollback();
            return res.status(400).json({
                error: "Confirm the booking before taking payment."
            });
        }

        if (status === "Cancelled") {
            await conn.rollback();
            return res.status(400).json({
                error: "This booking is cancelled."
            });
        }

        const bill = await getBill(conn, bookingId);

        if (!bill || bill.balance <= 0) {
            await conn.rollback();
            return res.status(400).json({
                error: "No outstanding balance remains."
            });
        }

        if (amount > bill.balance + 0.001) {
            await conn.rollback();
            return res.status(400).json({
                error:
                    "Amount is more than the balance due (₹" +
                    bill.balance +
                    ")."
            });
        }

        await conn.query(
            `INSERT INTO payments
                (booking_id, amount, payment_method, payment_status)
             VALUES (?, ?, ?, 'Paid')`,
            [bookingId, amount, method]
        );

        await conn.commit();

        return res.status(201).json({
            message: "Payment recorded.",
            balance: round(bill.balance - amount)
        });
    } catch (err) {
        if (conn) {
            try {
                await conn.rollback();
            } catch (_) {}
        }

        console.error("Could not record payment:", err);

        return res.status(500).json({
            error: "Could not record the payment."
        });
    } finally {
        if (conn) conn.release();
    }
});

// ==================================================
// RAZORPAY: VERIFY PAYMENT
// POST /api/payments/razorpay/verify
// ==================================================

router.post(
    "/razorpay/verify",
    requireRole("customer"),
    async (req, res) => {
        const bookingId = Number.parseInt(req.body.booking_id, 10);
        const orderId = String(req.body.razorpay_order_id || "");
        const paymentId = String(req.body.razorpay_payment_id || "");
        const signature = String(req.body.razorpay_signature || "");

        if (
            !Number.isSafeInteger(bookingId) ||
            bookingId <= 0 ||
            !orderId ||
            !paymentId ||
            !signature
        ) {
            return res.status(400).json({
                error: "Required payment verification details are missing."
            });
        }

        const expectedSignature = crypto
            .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
            .update(orderId + "|" + paymentId)
            .digest("hex");

        const received = Buffer.from(signature, "hex");
        const expected = Buffer.from(expectedSignature, "hex");

        if (
            received.length !== expected.length ||
            !crypto.timingSafeEqual(received, expected)
        ) {
            return res.status(400).json({
                error: "Payment signature verification failed."
            });
        }

        let conn;

        try {
            conn = await db.getConnection();
            await conn.beginTransaction();

            const [bookings] = await conn.query(
                `SELECT booking_id, booking_status
                 FROM bookings
                 WHERE booking_id = ? AND customer_id = ?
                 FOR UPDATE`,
                [bookingId, req.session.user.id]
            );

            if (bookings.length === 0) {
                await conn.rollback();
                return res.status(404).json({
                    error: "Booking not found."
                });
            }

            if (
                !["Confirmed", "Completed"].includes(
                    bookings[0].booking_status
                )
            ) {
                await conn.rollback();
                return res.status(400).json({
                    error: "This booking cannot accept payment."
                });
            }

            const [existing] = await conn.query(
                `SELECT payment_id
                 FROM payments
                 WHERE razorpay_order_id = ?
                    OR razorpay_payment_id = ?
                 FOR UPDATE`,
                [orderId, paymentId]
            );

            if (existing.length > 0) {
                await conn.rollback();
                return res.status(409).json({
                    error: "This payment reference has already been processed."
                });
            }

            const order = await razorpay.orders.fetch(orderId);

            if (
                order.id !== orderId ||
                order.currency !== "INR" ||
                order.status !== "paid"
            ) {
                await conn.rollback();
                return res.status(400).json({
                    error: "Razorpay order is not confirmed as paid."
                });
            }

            const payment = await razorpay.payments.fetch(paymentId);

            if (
                payment.id !== paymentId ||
                payment.order_id !== orderId ||
                payment.status !== "captured" ||
                payment.currency !== "INR" ||
                payment.amount !== order.amount
            ) {
                await conn.rollback();
                return res.status(400).json({
                    error: "Razorpay payment details could not be verified."
                });
            }

            const bill = await getBill(conn, bookingId);

            if (!bill || bill.balance <= 0) {
                await conn.rollback();
                return res.status(400).json({
                    error: "No outstanding balance remains."
                });
            }

            const expectedAmountPaise = Math.round(bill.balance * 100);

            if (order.amount !== expectedAmountPaise) {
                await conn.rollback();
                return res.status(409).json({
                    error: "The outstanding balance changed. Please refresh your bill."
                });
            }

            await conn.query(
                `INSERT INTO payments
                    (
                        booking_id,
                        amount,
                        payment_method,
                        payment_status,
                        razorpay_order_id,
                        razorpay_payment_id,
                        razorpay_signature
                    )
                 VALUES (?, ?, 'Razorpay', 'Paid', ?, ?, ?)`,
                [
                    bookingId,
                    payment.amount / 100,
                    orderId,
                    paymentId,
                    signature
                ]
            );

            await conn.commit();

            return res.json({
                message: "Payment verified and recorded successfully."
            });
        } catch (err) {
            if (conn) {
                try {
                    await conn.rollback();
                } catch (_) {}
            }

            console.error("Razorpay verification failed:", err);

            return res.status(500).json({
                error: "Could not verify and record the payment."
            });
        } finally {
            if (conn) conn.release();
        }
    }
);

// ==================================================
// STAFF: MARK PAYMENT AS REFUNDED
// PUT /api/payments/:id/refund
// ==================================================

router.put(
    "/:id/refund",
    requireRole("admin", "manager"),
    async (req, res) => {
        try {
            const [result] = await db.query(
                `UPDATE payments
                 SET payment_status = 'Refunded'
                 WHERE payment_id = ?
                   AND payment_status = 'Paid'`,
                [req.params.id]
            );

            if (result.affectedRows === 0) {
                return res.status(400).json({
                    error: "This payment cannot be refunded."
                });
            }

            return res.json({
                message: "Payment marked as refunded."
            });
        } catch (err) {
            console.error("Refund update failed:", err);

            return res.status(500).json({
                error: "Could not refund the payment."
            });
        }
    }
);

module.exports = router;