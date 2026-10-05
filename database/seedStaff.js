const bcrypt = require("bcrypt");
const db = require("../config/db");
const staff = [
  {
    name: "Shivendra Kumar Bhashker",
    username: "manager1",
    password: process.env.MANAGER_PASSWORD,
    designation: "Manager",
    department: "Management",
    email: "manager@innovahotel.com",
    salary: 40000,
  },
  {
    name: "Nikhil Verma",
    username: "reception1",
    password: process.env.RECEPTION_PASSWORD,
    designation: "Receptionist",
    department: "Front Desk",
    email: "reception@innovahotel.com",
    salary: 25000,
  },
];

if (!process.env.MANAGER_PASSWORD || !process.env.RECEPTION_PASSWORD) {
  console.error("MANAGER_PASSWORD and RECEPTION_PASSWORD are required");
  process.exit(1);
}

async function seedStaff() {
  try {
    for (const s of staff) {
      const [existing] = await db.query(
        "SELECT employee_id FROM employees WHERE username = ?",
        [s.username],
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
        [
          s.name,
          s.email,
          s.department,
          s.designation,
          s.username,
          hash,
          s.salary,
        ],
      );
      console.log("Created " + s.designation + ": " + s.username);
    }
  } catch (err) {
    console.log("Error:", err.message);
  }
  process.exit();
}

seedStaff();
