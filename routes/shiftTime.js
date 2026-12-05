// Pure helpers for shift times. No database here, so they are easy to test.
// A "shift day" is the calendar date the shift STARTED on.
// The server runs with TZ=Asia/Kolkata, so new Date(y, m, d, h, mi) is Indian time.

const OPEN_BEFORE_MIN = 60; // Mark In opens 1 hour before the shift starts

// "HH:MM:SS" -> minutes after midnight
function toMinutes(timeText) {
    const p = String(timeText).split(":");
    return Number(p[0]) * 60 + Number(p[1]);
}

// "YYYY-MM-DD" for a Date, in server (Indian) time
function dateText(d) {
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
}

// start and end instants of the shift that starts on dateStr (YYYY-MM-DD)
function shiftTimes(dateStr, shift) {
    const [y, mo, d] = dateStr.split("-").map(Number);
    const startMin = toMinutes(shift.start_time);
    const endMin = toMinutes(shift.end_time);
    const start = new Date(y, mo - 1, d, 0, startMin, 0, 0);
    // end <= start means the shift ends the next morning (night shift)
    const length = endMin > startMin ? endMin - startMin : endMin + 1440 - startMin;
    const end = new Date(start.getTime() + length * 60000);
    return { start, end };
}

// Which shift day does "now" belong to? Looks at today and yesterday.
// Returns { date, start, end, opens } or null when now is outside every window.
function currentShiftDay(now, shift) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today.getTime() - 86400000);
    const candidates = [dateText(today), dateText(yesterday)];
    for (const dateStr of candidates) {
        const t = shiftTimes(dateStr, shift);
        const opens = new Date(t.start.getTime() - OPEN_BEFORE_MIN * 60000);
        if (now >= opens && now <= t.end) {
            return { date: dateStr, start: t.start, end: t.end, opens };
        }
    }
    return null;
}

// minutes after shift start, grace applied. 06:15:59 -> Present, 06:16:00 -> Late 16
function lateInfo(arrival, shiftStart, graceMinutes) {
    const after = Math.floor((arrival.getTime() - shiftStart.getTime()) / 60000);
    if (after <= graceMinutes) return { status: "Present", late_minutes: 0 };
    return { status: "Late", late_minutes: after };
}

// worked hours between two instants, 2 decimals (works across midnight)
function hoursBetween(a, b) {
    return Math.round(((b - a) / 3600000) * 100) / 100;
}

module.exports = { currentShiftDay, shiftTimes, lateInfo, hoursBetween, dateText, OPEN_BEFORE_MIN };
