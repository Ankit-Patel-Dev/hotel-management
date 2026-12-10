// the hotel works in Indian time; attendance dates and shift windows depend on it
process.env.TZ = "Asia/Kolkata";
const express = require("express");
const session = require("express-session");
const path = require("path");
require("dotenv").config();
const db = require("./config/db");
const loginLimit = require("./middleware/loginLimit");

// the session secret signs the login cookie, so the server must not start without one
if (!process.env.SESSION_SECRET) {
    console.log("SESSION_SECRET is missing. Add it to your .env file.");
    process.exit(1);
}

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");   // do not advertise that this is Express

// small security headers
app.use(function (req, res, next) {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("X-Frame-Options", "SAMEORIGIN");
    res.set("Referrer-Policy", "same-origin");
    next();
});

app.use(express.json({ limit: "10kb" }));   // refuse very large request bodies

// session: the server remembers who is logged in using a cookie
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,                                   // JavaScript cannot read this cookie
        sameSite: "lax",                                  // not sent with cross-site POST, PUT or DELETE
        secure: process.env.NODE_ENV === "production",    // HTTPS only when deployed
        maxAge: 1000 * 60 * 60 * 2                        // 2 hours
    }
}));

app.use(express.static("public"));

// limit login attempts (must come before the auth routes)
app.use("/api/auth/login", loginLimit);
app.use("/api/auth/staff-login", loginLimit);

// routes
app.use("/api/rooms", require("./routes/roomRoutes"));
app.use("/api/room-types", require("./routes/roomTypeRoutes"));
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/bookings", require("./routes/bookingRoutes"));
app.use("/api/payments", require("./routes/paymentRoutes"));
app.use("/api/services", require("./routes/serviceRoutes"));
app.use("/api/customers", require("./routes/customerRoutes"));
app.use("/api/employees", require("./routes/employeeRoutes"));
app.use("/api/reports", require("./routes/reportRoutes"));
app.use("/api/movement", require("./routes/movementRoutes"));
app.use("/api/attendance", require("./routes/attendanceRoutes"));
app.use("/api/reviews", require("./routes/reviewRoutes"));
// quick check that the database is connected
app.get("/api/test", async (req, res) => {
    try {
        const [rows] = await db.query("SELECT COUNT(*) AS total FROM rooms");
        res.json({ message: "Database connected", rooms: rows[0].total });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Database connection failed" });
    }
});

// unknown address: API calls get JSON, pages get the 404 page
app.use(function (req, res) {
    if (req.path.startsWith("/api/")) {
        return res.status(404).json({ error: "Not found." });
    }
    res.status(404).sendFile(path.join(__dirname, "public", "404.html"));
});

// last stop for errors, so the browser never sees a stack trace
app.use(function (err, req, res, next) {
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ error: "Invalid request body." });
    }
    if (err.type === "entity.too.large") {
        return res.status(413).json({ error: "Request is too large." });
    }
    console.log(err);
    res.status(500).json({ error: "Something went wrong." });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log("Server running at http://localhost:" + PORT);
});