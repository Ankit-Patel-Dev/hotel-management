const express = require("express");
const session = require("express-session");
require("dotenv").config();
const db = require("./config/db");
const { requireRole } = require("./middleware/auth");
const path = require("path");

const app = express();

app.use(express.json());

// session: the server remembers who is logged in using a cookie
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,                 // JavaScript cannot read this cookie
        maxAge: 1000 * 60 * 60 * 2      // 2 hours
    }
}));

app.use(express.static("public"));

// routes
app.use("/api/rooms", require("./routes/roomRoutes"));
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/bookings", require("./routes/bookingRoutes"));
app.use("/api/payments", require("./routes/paymentRoutes"));
app.use("/api/services", require("./routes/serviceRoutes"));
app.use("/api/customers", require("./routes/customerRoutes"));
app.use("/api/employees", require("./routes/employeeRoutes"));
app.use("/api/room-types", require("./routes/roomTypeRoutes"));
app.use("/api/reports", require("./routes/reportRoutes"));
// test route to check the database connection
app.get("/api/test", async (req, res) => {
    try {
        const [rows] = await db.query("SELECT COUNT(*) AS total FROM rooms");
        res.json({ message: "Database connected", rooms: rows[0].total });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Database connection failed" });
    }
});

// temporary route to test role checking (we remove it later)
app.get("/api/admin-test", requireRole("admin"), (req, res) => {
    res.json({ message: "Hello admin " + req.session.user.name });
});

// unknown address: API calls get JSON, pages get the 404 page
app.use(function (req, res) {
    if (req.path.startsWith("/api/")) {
        return res.status(404).json({ error: "Not found." });
    }
    res.status(404).sendFile(path.join(__dirname, "public", "404.html"));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log("Server running at http://localhost:" + PORT);
});