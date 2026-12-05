// Plain Node tests for shiftTime.js
// Run with: TZ=Asia/Kolkata node routes/shiftTime.test.js

const { currentShiftDay, shiftTimes, lateInfo, hoursBetween, dateText } = require("./shiftTime");

const morning = { shift_name: "Morning", start_time: "06:00:00", end_time: "14:00:00", grace_minutes: 15 };
const night = { shift_name: "Night", start_time: "22:00:00", end_time: "06:00:00", grace_minutes: 15 };

let failed = 0;

function check(name, ok, detail) {
    if (ok) {
        console.log("OK:", name);
    } else {
        failed++;
        console.log("FAIL:", name, detail ? "-> " + detail : "");
    }
}

// Morning shift window tests
const m0612 = new Date(2026, 11, 5, 6, 12, 0);
const w0612 = currentShiftDay(m0612, morning);
check("Morning 06:12 gives date today", w0612 && w0612.date === "2026-12-05", JSON.stringify(w0612));

const m0510 = new Date(2026, 11, 5, 5, 10, 0);
const w0510 = currentShiftDay(m0510, morning);
check("Morning 05:10 is inside window", w0510 && w0510.date === "2026-12-05", JSON.stringify(w0510));

const m0430 = new Date(2026, 11, 5, 4, 30, 0);
check("Morning 04:30 is outside window", currentShiftDay(m0430, morning) === null);

const m1401 = new Date(2026, 11, 5, 14, 1, 0);
check("Morning 14:01 is outside window", currentShiftDay(m1401, morning) === null);

// Night shift (22:00 to 06:00) tests
const n0100 = new Date(2026, 11, 6, 1, 0, 0);
const wn0100 = currentShiftDay(n0100, night);
check("Night 01:00 on 6th belongs to 5th", wn0100 && wn0100.date === "2026-12-05", JSON.stringify(wn0100));

const n2230 = new Date(2026, 11, 5, 22, 30, 0);
const wn2230 = currentShiftDay(n2230, night);
check("Night 22:30 on 5th belongs to 5th", wn2230 && wn2230.date === "2026-12-05", JSON.stringify(wn2230));

const n2110 = new Date(2026, 11, 5, 21, 10, 0);
const wn2110 = currentShiftDay(n2110, night);
check("Night 21:10 on 5th is inside window", wn2110 && wn2110.date === "2026-12-05", JSON.stringify(wn2110));

const n1200 = new Date(2026, 11, 5, 12, 0, 0);
check("Night 12:00 is outside window", currentShiftDay(n1200, night) === null);

const nightBounds = shiftTimes("2026-12-05", night);
check("Night shift end falls on next day", dateText(nightBounds.end) === "2026-12-06", dateText(nightBounds.end));

// lateInfo tests (grace = 15)
const shiftStart = new Date(2026, 11, 5, 6, 0, 0);

const l061559 = lateInfo(new Date(2026, 11, 5, 6, 15, 59), shiftStart, 15);
check("06:15:59 is Present with 0", l061559.status === "Present" && l061559.late_minutes === 0, JSON.stringify(l061559));

const l061600 = lateInfo(new Date(2026, 11, 5, 6, 16, 0), shiftStart, 15);
check("06:16:00 is Late with 16", l061600.status === "Late" && l061600.late_minutes === 16, JSON.stringify(l061600));

const l0550 = lateInfo(new Date(2026, 11, 5, 5, 50, 0), shiftStart, 15);
check("05:50 is Present with 0", l0550.status === "Present" && l0550.late_minutes === 0, JSON.stringify(l0550));

const l0730 = lateInfo(new Date(2026, 11, 5, 7, 30, 0), shiftStart, 15);
check("07:30 is Late with 90", l0730.status === "Late" && l0730.late_minutes === 90, JSON.stringify(l0730));

// hoursBetween across midnight
const hrs = hoursBetween(new Date(2026, 11, 5, 22, 0, 0), new Date(2026, 11, 6, 6, 30, 0));
check("hoursBetween 22:00 to 06:30 next day is 8.5", hrs === 8.5, String(hrs));

if (failed > 0) {
    console.log("Tests failed:", failed);
    process.exit(1);
}
console.log("All shiftTime tests passed.");
