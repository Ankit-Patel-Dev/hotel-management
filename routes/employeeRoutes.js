const express = require("express");
const bcrypt = require("bcrypt");
const db = require("../config/db");
const { requireRole } = require("../middleware/auth");

const router = express.Router();

// every route in this file is for admin and manager only
router.use(requireRole("admin", "manager"));

const designations = ["Manager", "Receptionist", "Waiter", "Cleaner", "Security Guard"];
const loginRoles = ["Manager", "Receptionist"];
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// only an admin may touch Manager accounts
function canManage(req, designation) {
    return designation !== "Manager" || req.session.user.role === "admin";
}

// checks the common fields, returns { error } or { data }
function clean(body, designation) {
    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const department = String(body.department || "").trim();
    const joining = String(body.joining_date || "").trim();
    const salary = body.salary === "" || body.salary == null ? null : Number(body.salary);

    if (name.length < 3) return { error: "Enter the employee's full name." };
    if (!designations.includes(designation)) return { error: "Choose a designation." };
    if (phone !== "" && !/^[0-9]{10}$/.test(phone)) return { error: "Phone must be 10 digits." };
    if (email !== "" && !emailPattern.test(email)) return { error: "Enter a valid email." };
    if (department.length > 50) return { error: "Department is too long." };
    if (joining !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(joining)) return { error: "Joining date is not valid." };
    if (salary !== null && !(salary >= 0 && salary <= 9999999)) return { error: "Enter a valid salary." };

    return {
        data: {
            name, designation,
            phone: phone || null,
            email: email || null,
            department: department || null,
            joining: joining || null,
            salary
        }
    };
}

// finds the employee, or sends the error reply and returns null
async function loadEmployee(req, res) {
    const [rows] = await db.query("SELECT * FROM employees WHERE employee_id = ?", [req.params.id]);
    if (rows.length === 0) {
        res.status(404).json({ error: "Employee not found." });
        return null;
    }
    if (!canManage(req, rows[0].designation)) {
        res.status(403).json({ error: "Only an admin can change a Manager." });
        return null;
    }
    return rows[0];
}

// returns the numeric shift_id if it exists in shifts, otherwise null
async function validShiftId(value) {
    const id = parseInt(value, 10);
    if (!Number.isInteger(id) || id <= 0) return null;
    const [rows] = await db.query("SELECT shift_id FROM shifts WHERE shift_id = ?", [id]);
    return rows.length > 0 ? id : null;
}

// GET /api/employees  (never sends password_hash)
router.get("/", async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT e.employee_id, e.name, e.phone, e.email, e.department, e.designation, e.username,
                    e.login_required, DATE_FORMAT(e.joining_date, '%Y-%m-%d') AS joining_date,
                    e.salary, e.status, e.shift_id, s.shift_name
             FROM employees e
             LEFT JOIN shifts s ON s.shift_id = e.shift_id
             ORDER BY e.status, e.employee_id`
        );
        res.json(rows);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load employees." });
    }
});

// GET /api/employees/stats
router.get("/stats", async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT SUM(status = 'Active') AS active,
                    SUM(status = 'Terminated') AS terminated_count,
                    SUM(status = 'Active' AND login_required = TRUE) AS with_login
             FROM employees`
        );
        res.json({
            active: Number(rows[0].active || 0),
            terminated: Number(rows[0].terminated_count || 0),
            with_login: Number(rows[0].with_login || 0)
        });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load stats." });
    }
});

// POST /api/employees
router.post("/", async (req, res) => {
    const designation = String(req.body.designation || "");
    const checked = clean(req.body, designation);
    if (checked.error) return res.status(400).json({ error: checked.error });
    const e = checked.data;

    if (!canManage(req, designation)) {
        return res.status(403).json({ error: "Only an admin can add a Manager." });
    }

    let username = null;
    let hash = null;
    const needsLogin = loginRoles.includes(designation);

    try {
        let shiftId = null;
        if (req.body.shift_id !== undefined && req.body.shift_id !== null && String(req.body.shift_id).trim() !== "") {
            shiftId = await validShiftId(req.body.shift_id);
            if (!shiftId) return res.status(400).json({ error: "Choose a valid shift." });
        } else {
            const [morning] = await db.query("SELECT shift_id FROM shifts WHERE shift_name = 'Morning' LIMIT 1");
            shiftId = morning.length > 0 ? morning[0].shift_id : null;
        }

        if (needsLogin) {
            username = String(req.body.username || "").trim();
            const password = String(req.body.password || "");

            // no @ allowed, so a username can never look like a customer email
            if (!/^[A-Za-z0-9_.]{3,30}$/.test(username)) {
                return res.status(400).json({ error: "Username: 3 to 30 letters, digits, _ or . (no @)." });
            }
            if (password.length < 6) {
                return res.status(400).json({ error: "Password must be at least 6 characters." });
            }

            // the staff login looks in admins first, so the name must be free in both tables
            const [a] = await db.query("SELECT admin_id FROM admins WHERE username = ?", [username]);
            const [b] = await db.query("SELECT employee_id FROM employees WHERE username = ?", [username]);
            if (a.length > 0 || b.length > 0) {
                return res.status(409).json({ error: "This username is already taken." });
            }

            hash = await bcrypt.hash(password, 10);
        }

        await db.query(
            `INSERT INTO employees
             (name, phone, email, department, designation, username, password_hash,
              login_required, joining_date, salary, shift_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [e.name, e.phone, e.email, e.department, e.designation, username, hash,
             needsLogin, e.joining || new Date().toISOString().slice(0, 10), e.salary, shiftId]
        );
        res.status(201).json({ message: e.designation + " added." });
    } catch (err) {
        if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "This email is already used by another employee." });
        }
        console.log(err);
        res.status(500).json({ error: "Could not add the employee." });
    }
});

// PUT /api/employees/:id  (designation and username stay fixed)
router.put("/:id", async (req, res) => {
    try {
        const emp = await loadEmployee(req, res);
        if (!emp) return;

        const checked = clean(req.body, emp.designation);
        if (checked.error) return res.status(400).json({ error: checked.error });
        const e = checked.data;

        // optional password reset, only for staff who can login
        const newPassword = String(req.body.new_password || "");
        let hash = null;
        if (newPassword !== "") {
            if (!loginRoles.includes(emp.designation)) {
                return res.status(400).json({ error: "This employee has no login." });
            }
            if (newPassword.length < 6) {
                return res.status(400).json({ error: "Password must be at least 6 characters." });
            }
            hash = await bcrypt.hash(newPassword, 10);
        }

        let shiftId = undefined;
        if (req.body.shift_id !== undefined && req.body.shift_id !== null && String(req.body.shift_id).trim() !== "") {
            shiftId = await validShiftId(req.body.shift_id);
            if (!shiftId) return res.status(400).json({ error: "Choose a valid shift." });
        }

        let sql = "UPDATE employees SET name = ?, phone = ?, email = ?, department = ?, joining_date = ?, salary = ?";
        const values = [e.name, e.phone, e.email, e.department, e.joining || emp.joining_date, e.salary];
        if (shiftId !== undefined) {
            sql += ", shift_id = ?";
            values.push(shiftId);
        }
        if (hash) {
            sql += ", password_hash = ?";
            values.push(hash);
        }
        sql += " WHERE employee_id = ?";
        values.push(emp.employee_id);

        await db.query(sql, values);
        res.json({ message: "Employee updated." });
    } catch (err) {
        if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "This email is already used by another employee." });
        }
        console.log(err);
        res.status(500).json({ error: "Could not update the employee." });
    }
});

// PUT /api/employees/:id/terminate  (status change, never a delete)
router.put("/:id/terminate", async (req, res) => {
    try {
        const emp = await loadEmployee(req, res);
        if (!emp) return;

        const me = req.session.user;
        if (me.role !== "admin" && me.id === emp.employee_id) {
            return res.status(400).json({ error: "You cannot terminate your own account." });
        }
        if (emp.status === "Terminated") {
            return res.status(400).json({ error: "Already terminated." });
        }

        await db.query("UPDATE employees SET status = 'Terminated' WHERE employee_id = ?", [emp.employee_id]);
        res.json({ message: emp.name + " terminated. They can no longer login." });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not terminate the employee." });
    }
});

// PUT /api/employees/:id/reactivate
router.put("/:id/reactivate", async (req, res) => {
    try {
        const emp = await loadEmployee(req, res);
        if (!emp) return;

        if (emp.status === "Active") {
            return res.status(400).json({ error: "Already active." });
        }

        await db.query("UPDATE employees SET status = 'Active' WHERE employee_id = ?", [emp.employee_id]);
        res.json({ message: emp.name + " is active again." });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not reactivate the employee." });
    }
});

module.exports = router;