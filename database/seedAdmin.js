const bcrypt = require("bcrypt");
const db = require("../config/db");

async function seedAdmin() {
    const username = "admin";
    const password = "Admin@123"; // starting password, change it later

    try {
        // do nothing if this admin already exists
        const [existing] = await db.query(
            "SELECT admin_id FROM admins WHERE username = ?",
            [username]
        );
        if (existing.length > 0) {
            console.log("Admin already exists.");
            process.exit();
        }

        // turn the password into a bcrypt hash
        const hash = await bcrypt.hash(password, 10);

        await db.query(
            "INSERT INTO admins (name, username, password_hash, email) VALUES (?, ?, ?, ?)",
            ["Hotel Admin", username, hash, "admin@innovahotel.com"]
        );

        console.log("Admin created. Username: " + username);
    } catch (err) {
        console.log("Error:", err.message);
    }

    process.exit();
}

seedAdmin();