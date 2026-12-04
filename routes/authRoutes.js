const express = require("express");
const bcrypt = require("bcrypt");
const db = require("../config/db");

const router = express.Router();

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// gives the user a brand new session id when they login
function startSession(req, user) {
  return new Promise(function (resolve, reject) {
    req.session.regenerate(function (err) {
      if (err) return reject(err);
      req.session.user = user;
      resolve();
    });
  });
}
// POST /api/auth/register  (customers only)
router.post("/register", async (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "")
    .trim()
    .toLowerCase();
  const phone = String(req.body.phone || "").trim();
  const password = String(req.body.password || "");

  // the server checks again, because frontend checks can be bypassed
  if (name.length < 3)
    return res.status(400).json({ error: "Enter your full name." });
  if (!emailPattern.test(email))
    return res.status(400).json({ error: "Enter a valid email." });
  if (!/^[0-9]{10}$/.test(phone))
    return res.status(400).json({ error: "Enter a 10-digit phone number." });
  if (password.length < 6)
    return res
      .status(400)
      .json({ error: "Password must be at least 6 characters." });

  try {
    const [existing] = await db.query(
      "SELECT customer_id FROM customers WHERE email = ?",
      [email],
    );
    if (existing.length > 0) {
      return res
        .status(409)
        .json({ error: "This email is already registered." });
    }

    // never store the plain password, only the bcrypt hash
    const hash = await bcrypt.hash(password, 10);

    const result = await db.query(
      "INSERT INTO customers (name, email, password_hash, phone) VALUES (?, ?, ?, ?)",
      [name, email, hash, phone],
    );

    // log the new customer in straight away, same as the login route does
    await startSession(req, {
      id: result[0].insertId,
      name: name,
      role: "customer",
    });

    res.status(201).json({
      message: "Account created.",
      role: "customer",
      redirect: "customer/dashboard.html",
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ error: "Could not create account." });
  }
});

// POST /api/auth/login  (checks only the customers table)
router.post("/login", async (req, res) => {
  const email = String(req.body.email || "")
    .trim()
    .toLowerCase();
  const password = String(req.body.password || "");

  try {
    const [rows] = await db.query(
      "SELECT customer_id, name, password_hash FROM customers WHERE email = ?",
      [email],
    );
    const customer = rows[0];
    const match = customer
      ? await bcrypt.compare(password, customer.password_hash)
      : false;

    // same message for wrong email and wrong password
    if (!match) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    // customer login
    await startSession(req, {
      id: customer.customer_id,
      name: customer.name,
      role: "customer",
    });
    res.json({
      message: "Login successful.",
      role: "customer",
      redirect: "customer/dashboard.html",
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ error: "Login failed." });
  }
});

// POST /api/auth/staff-login  (admins first, then employees)
router.post("/staff-login", async (req, res) => {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "");
  const invalid = { error: "Invalid username or password." };

  // staff use usernames, never emails
  if (username === "" || username.includes("@")) {
    return res.status(401).json(invalid);
  }

  try {
    // 1. admins table
    const [admins] = await db.query(
      "SELECT admin_id, name, password_hash FROM admins WHERE username = ?",
      [username],
    );

    if (admins.length > 0) {
      const ok = await bcrypt.compare(password, admins[0].password_hash);
      if (!ok) return res.status(401).json(invalid);

      // admin login
      await startSession(req, {
        id: admins[0].admin_id,
        name: admins[0].name,
        role: "admin",
      });

      return res.json({
        message: "Login successful.",
        role: "admin",
        redirect: "admin/dashboard.html",
      });
    }

    // 2. employees table: must be Active and allowed to login
    const [employees] = await db.query(
      `SELECT employee_id, name, designation, password_hash
             FROM employees
             WHERE username = ? AND status = 'Active' AND login_required = TRUE`,
      [username],
    );

    if (employees.length === 0 || !employees[0].password_hash) {
      return res.status(401).json(invalid);
    }

    const emp = employees[0];
    const role = emp.designation.toLowerCase();

    // only Manager and Receptionist have a dashboard
    if (role !== "manager" && role !== "receptionist") {
      return res.status(401).json(invalid);
    }

    const ok = await bcrypt.compare(password, emp.password_hash);
    if (!ok) return res.status(401).json(invalid);

    // employee login
    await startSession(req, {
      id: emp.employee_id,
      name: emp.name,
      role: role,
    });
    res.json({
      message: "Login successful.",
      role: role,
      redirect: "employee/dashboard.html",
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ error: "Login failed." });
  }
});

// GET /api/auth/me  (who is logged in?)
router.get("/me", (req, res) => {
  if (req.session.user) {
    res.json({ loggedIn: true, user: req.session.user });
  } else {
    res.json({ loggedIn: false });
  }
});

// POST /api/auth/logout
router.post("/logout", (req, res) => {
  req.session.destroy(function () {
    res.clearCookie("connect.sid");
    res.json({ message: "Logged out." });
  });
});

module.exports = router;
