const bcrypt = require("bcrypt");
const db = require("../config/db");

const staff = [
    { name: "Rohit Sharma", username: "manager1", password: "Manager@123",
      designation: "Manager", department: "Management", email: "manager@innovahotel.com", salary: 40000 },
    { name: "Neha Verma", username: "reception1", password: "Reception@123",
      designation: "Receptionist", department: "Front Desk", email: "reception@innovahotel.com", salary: 25000 }
];

async function seedStaff() {
    try {
        for (const s of staff) {
            const [existing] = await db.query(
                "SELECT employee_id FROM employees WHERE username = ?",
                [s.username]
            );
            if (existing.length > 0) {
                console.log(s.username + " already exists.");
                continue;
            }

            const hash = await bcrypt.hash(s.password, 10);

            await db.query(
                `INSERT INTO employees
                 (name, email, department, designation, username, password_hash, login_required, joining_date, salary)
                 VALUES (?, ?, ?, ?, ?, ?, TRUE, CURDATE(), ?)`,
                [s.name, s.email, s.department, s.designation, s.username, hash, s.salary]
            );
            console.log("Created " + s.designation + ": " + s.username);
        }
    } catch (err) {
        console.log("Error:", err.message);
    }
    process.exit();
}

seedStaff();