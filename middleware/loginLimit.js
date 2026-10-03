// limits login attempts, so a password cannot be guessed by trying thousands of times
const attempts = new Map();   // "ip|name" -> { count, resetAt }
const MAX_ATTEMPTS = 10;
const WINDOW = 15 * 60 * 1000;   // 15 minutes

function loginLimit(req, res, next) {
    const body = req.body || {};
    const who = String(body.email || body.username || "").trim().toLowerCase();
    const key = req.ip + "|" + who;
    const now = Date.now();

    let entry = attempts.get(key);
    if (!entry || entry.resetAt < now) {
        entry = { count: 0, resetAt: now + WINDOW };
        attempts.set(key, entry);
    }

    entry.count++;

    if (entry.count > MAX_ATTEMPTS) {
        const minutes = Math.ceil((entry.resetAt - now) / 60000);
        return res.status(429).json({ error: "Too many attempts. Try again in " + minutes + " minute(s)." });
    }
    next();
}

// remove old entries every 10 minutes, so the Map does not grow forever
setInterval(function () {
    const now = Date.now();
    attempts.forEach(function (entry, key) {
        if (entry.resetAt < now) attempts.delete(key);
    });
}, 10 * 60 * 1000).unref();

module.exports = loginLimit;