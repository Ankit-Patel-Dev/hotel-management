const express = require("express");
require("dotenv").config();
const db = require("./config/db");

const app = express();

app.use(express.json());
app.use(express.static("public"));
app.use("/api/rooms", require("./routes/roomRoutes"));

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

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log("Server running at http://localhost:" + PORT);
});