// user must be logged in
function requireLogin(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({ error: "Please login first." });
    }
    next();
}

// user must have one of the given roles, e.g. requireRole("admin", "manager")
function requireRole(...roles) {
    return function (req, res, next) {
        if (!req.session.user) {
            return res.status(401).json({ error: "Please login first." });
        }
        if (!roles.includes(req.session.user.role)) {
            return res.status(403).json({ error: "You do not have permission." });
        }
        next();
    };
}

module.exports = { requireLogin, requireRole };