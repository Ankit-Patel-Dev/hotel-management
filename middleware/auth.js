const db = require("../config/db");

// user must be logged in
function requireLogin(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({ error: "Please login first." });
    }
    next();
}

// user must have one of the given roles, e.g. requireRole("admin", "manager")
function requireRole(...roles) {
    return async function (req, res, next) {
        const user = req.session.user;

        if (!user) {
            return res.status(401).json({ error: "Please login first." });
        }
        if (!roles.includes(user.role)) {
            return res.status(403).json({ error: "You do not have permission." });
        }

        // employees: the account must still be Active
        if (user.role === "manager" || user.role === "receptionist") {
            try {
                const [rows] = await db.query(
                    "SELECT status FROM employees WHERE employee_id = ?",
                    [user.id]
                );
                if (rows.length === 0 || rows[0].status !== "Active") {
                    return req.session.destroy(function () {
                        res.status(401).json({ error: "Your account is no longer active." });
                    });
                }
            } catch (err) {
                console.log(err);
                return res.status(500).json({ error: "Could not check your account." });
            }
        }

        next();
    };
}

module.exports = { requireLogin, requireRole };