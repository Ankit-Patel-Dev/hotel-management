const express = require("express");
const db = require("../config/db");
const { requireRole } = require("../middleware/auth");
const {
    currentShiftDay,
    shiftTimes,
    lateInfo,
    hoursBetween,
    dateText,
    OPEN_BEFORE_MIN
} = require("./shiftTime");

const router = express.Router();

const anyStaff = requireRole("admin", "manager", "receptionist");
const selfRoles = requireRole("manager", "receptionist");
const bossRoles = requireRole("admin", "manager");

const VALID_STATUSES = ["Present", "Late", "Half Day", "Absent", "On Leave"];
const CHECKOUT_GRACE_MS = 4 * 3600000;
const ARRIVAL_WINDOW_MS = 12 * 3600000;

// "YYYY-MM-DD HH:MM:SS" in server (Indian) time
function dateTimeText(d) {
    const h = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    const s = String(d.getSeconds()).padStart(2, "0");
    return dateText(d) + " " + h + ":" + mi + ":" + s;
}

// "06:12 AM" in server (Indian) time
function shortTimeText(d) {
    return d.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    });
}

// strict "YYYY-MM-DD" check
function validDate(value) {
    const text = String(value || "").trim();
    const m = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) {
        return null;
    }
    return text;
}

// strict "YYYY-MM-DDTHH:MM" parser for datetime-local inputs
function parseDateTimeLocal(value) {
    const text = String(value || "").trim();
    const m = text.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const h = Number(m[4]);
    const mi = Number(m[5]);
    const dt = new Date(y, mo - 1, d, h, mi, 0, 0);
    if (
        dt.getFullYear() !== y ||
        dt.getMonth() !== mo - 1 ||
        dt.getDate() !== d ||
        dt.getHours() !== h ||
        dt.getMinutes() !== mi
    ) {
        return null;
    }
    return dt;
}

// validates "YYYY-MM" and returns { month, start, end } or null
function parseMonth(value, fallbackDate) {
    const text = value ? String(value).trim() : dateText(fallbackDate).slice(0, 7);
    const m = text.match(/^(\d{4})-(\d{2})$/);
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    if (mo < 1 || mo > 12) return null;
    const lastDay = new Date(y, mo, 0).getDate();
    return {
        month: text,
        start: text + "-01",
        end: text + "-" + String(lastDay).padStart(2, "0")
    };
}

// returns the employee row joined to their assigned shift, or null
async function loadMyShift(employeeId, conn) {
    const runner = conn || db;
    const [rows] = await runner.query(
        `SELECT e.employee_id, e.name, e.designation, e.status, e.shift_id,
                s.shift_name, s.start_time, s.end_time, s.grace_minutes
         FROM employees e
         LEFT JOIN shifts s ON s.shift_id = e.shift_id
         WHERE e.employee_id = ?`,
        [employeeId]
    );
    return rows[0] || null;
}

// finds the shift day whose check-out grace window (end + 4h) still covers "now"
function activeCheckoutWindow(now, shift) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today.getTime() - 86400000);
    const candidates = [dateText(today), dateText(yesterday)];
    for (const dateStr of candidates) {
        const t = shiftTimes(dateStr, shift);
        const opens = new Date(t.start.getTime() - OPEN_BEFORE_MIN * 60000);
        const outDeadline = new Date(t.end.getTime() + CHECKOUT_GRACE_MS);
        if (now >= opens && now <= outDeadline) {
            return { date: dateStr, start: t.start, end: t.end, opens, outDeadline };
        }
    }
    return null;
}

// GET /api/attendance/shifts  (any logged-in staff)
router.get("/shifts", anyStaff, async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT shift_id, shift_name,
                    TIME_FORMAT(start_time, '%H:%i') AS start_time,
                    TIME_FORMAT(end_time, '%H:%i') AS end_time,
                    grace_minutes
             FROM shifts
             ORDER BY start_time`
        );
        res.json(rows);
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load shifts." });
    }
});

// GET /api/attendance/me?month=YYYY-MM  (manager, receptionist)
router.get("/me", selfRoles, async (req, res) => {
    const now = new Date();
    const parsedMonth = parseMonth(req.query.month, now);
    if (!parsedMonth) {
        return res.status(400).json({ error: "Month must look like 2026-12." });
    }

    try {
        const emp = await loadMyShift(req.session.user.id);
        if (!emp) return res.status(404).json({ error: "Employee not found." });

        const shiftInfo = emp.shift_id
            ? {
                shift_name: emp.shift_name,
                start_time: String(emp.start_time).slice(0, 5),
                end_time: String(emp.end_time).slice(0, 5),
                grace_minutes: emp.grace_minutes
            }
            : null;

        const today = {
            date: dateText(now),
            row: null,
            can_mark_in: false,
            can_mark_out: false,
            message: ""
        };

        if (!emp.shift_id) {
            today.message = "Ask your manager to assign a shift.";
        } else {
            const win = currentShiftDay(now, emp);
            const outWin = activeCheckoutWindow(now, emp);
            const target = win || outWin;

            if (target) {
                const [existing] = await db.query(
                    `SELECT DATE_FORMAT(a.attendance_date, '%Y-%m-%d') AS attendance_date,
                            a.status, a.check_in, a.check_out,
                            DATE_FORMAT(a.check_in, '%d %b %Y, %h:%i %p') AS check_in_text,
                            DATE_FORMAT(a.check_out, '%d %b %Y, %h:%i %p') AS check_out_text,
                            DATE_FORMAT(a.check_in, '%h:%i %p') AS check_in_time,
                            a.late_minutes, a.edited_by, a.note
                     FROM attendance a
                     WHERE a.employee_id = ? AND a.attendance_date = ?`,
                    [emp.employee_id, target.date]
                );

                if (existing.length > 0) {
                    const r = existing[0];
                    const hrs = r.check_in && r.check_out
                        ? hoursBetween(new Date(r.check_in), new Date(r.check_out))
                        : null;
                    today.date = target.date;
                    today.row = {
                        attendance_date: r.attendance_date,
                        status: r.status,
                        check_in_text: r.check_in_text,
                        check_out_text: r.check_out_text,
                        check_in_time: r.check_in_time,
                        late_minutes: r.late_minutes,
                        working_hours: hrs,
                        edited_by: r.edited_by,
                        note: r.note
                    };

                    if (r.check_in && !r.check_out && now <= new Date(target.end.getTime() + CHECKOUT_GRACE_MS)) {
                        today.can_mark_out = true;
                        if (!win) today.message = "Your shift has ended, you can still mark out.";
                    } else if (r.check_in && !r.check_out) {
                        today.message = "Check-out time has passed, ask your manager.";
                    } else if (r.check_out) {
                        today.message = "Completed for this shift.";
                    } else {
                        today.message = "Attendance already recorded (" + r.status + ").";
                    }
                } else if (win) {
                    today.date = win.date;
                    today.can_mark_in = true;
                } else {
                    today.message = "Your shift has ended.";
                }
            } else {
                const todayTimes = shiftTimes(dateText(now), emp);
                const todayOpens = new Date(todayTimes.start.getTime() - OPEN_BEFORE_MIN * 60000);
                today.message = now < todayOpens
                    ? "Your shift has not started yet."
                    : "Your shift has ended.";
            }
        }

        const [monthRows] = await db.query(
            `SELECT DATE_FORMAT(a.attendance_date, '%d %b %Y') AS attendance_date,
                    s.shift_name, a.status, a.check_in, a.check_out,
                    DATE_FORMAT(a.check_in, '%d %b %Y, %h:%i %p') AS check_in_text,
                    DATE_FORMAT(a.check_out, '%d %b %Y, %h:%i %p') AS check_out_text,
                    a.late_minutes, a.edited_by, a.note
             FROM attendance a
             JOIN shifts s ON s.shift_id = a.shift_id
             WHERE a.employee_id = ? AND a.attendance_date BETWEEN ? AND ?
             ORDER BY a.attendance_date DESC`,
            [emp.employee_id, parsedMonth.start, parsedMonth.end]
        );

        const summary = {
            present: 0,
            late: 0,
            half_day: 0,
            absent: 0,
            on_leave: 0,
            total_late_minutes: 0
        };

        const rows = monthRows.map(function (r) {
            if (r.status === "Present") summary.present++;
            else if (r.status === "Late") summary.late++;
            else if (r.status === "Half Day") summary.half_day++;
            else if (r.status === "Absent") summary.absent++;
            else if (r.status === "On Leave") summary.on_leave++;
            summary.total_late_minutes += Number(r.late_minutes || 0);

            return {
                attendance_date: r.attendance_date,
                shift_name: r.shift_name,
                status: r.status,
                check_in_text: r.check_in_text,
                check_out_text: r.check_out_text,
                late_minutes: Number(r.late_minutes || 0),
                working_hours: r.check_in && r.check_out
                    ? hoursBetween(new Date(r.check_in), new Date(r.check_out))
                    : null,
                edited_by: r.edited_by,
                note: r.note
            };
        });

        res.json({
            employee: { name: emp.name, designation: emp.designation },
            shift: shiftInfo,
            today,
            month: parsedMonth.month,
            rows,
            summary
        });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load your attendance." });
    }
});

// POST /api/attendance/me/in  (manager, receptionist)
router.post("/me/in", selfRoles, async (req, res) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        const emp = await loadMyShift(req.session.user.id, conn);
        if (!emp || emp.status !== "Active") {
            await conn.rollback();
            return res.status(403).json({ error: "Your account is not active." });
        }
        if (!emp.shift_id) {
            await conn.rollback();
            return res.status(400).json({ error: "Ask your manager to assign a shift." });
        }

        const now = new Date();
        const win = currentShiftDay(now, emp);
        if (!win) {
            await conn.rollback();
            return res.status(400).json({
                error: "You can mark attendance from 1 hour before your shift until it ends."
            });
        }

        const [existing] = await conn.query(
            "SELECT attendance_id FROM attendance WHERE employee_id = ? AND attendance_date = ? FOR UPDATE",
            [emp.employee_id, win.date]
        );
        if (existing.length > 0) {
            await conn.rollback();
            return res.status(400).json({ error: "Attendance is already recorded for this shift." });
        }

        const info = lateInfo(now, win.start, emp.grace_minutes);
        await conn.query(
            `INSERT INTO attendance
             (employee_id, shift_id, attendance_date, check_in, late_minutes, status, marked_by)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [emp.employee_id, emp.shift_id, win.date, dateTimeText(now),
             info.late_minutes, info.status, req.session.user.name]
        );

        await conn.commit();

        const timeLabel = shortTimeText(now);
        const msg = info.status === "Present"
            ? "Marked Present at " + timeLabel + "."
            : "Marked Late (" + info.late_minutes + " min) at " + timeLabel + ".";
        res.status(201).json({ message: msg });
    } catch (err) {
        await conn.rollback();
        if (err.code === "ER_DUP_ENTRY") {
            return res.status(400).json({ error: "Attendance is already recorded for this shift." });
        }
        console.log(err);
        res.status(500).json({ error: "Could not mark attendance." });
    } finally {
        conn.release();
    }
});

// POST /api/attendance/me/out  (manager, receptionist)
router.post("/me/out", selfRoles, async (req, res) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        const emp = await loadMyShift(req.session.user.id, conn);
        if (!emp || emp.status !== "Active") {
            await conn.rollback();
            return res.status(403).json({ error: "Your account is not active." });
        }
        if (!emp.shift_id) {
            await conn.rollback();
            return res.status(400).json({ error: "Ask your manager to assign a shift." });
        }

        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const todayStr = dateText(today);
        const yesterdayStr = dateText(new Date(today.getTime() - 86400000));
        const outWin = activeCheckoutWindow(now, emp);

        const [rows] = await conn.query(
            `SELECT attendance_id, DATE_FORMAT(attendance_date, '%Y-%m-%d') AS attendance_date,
                    check_in, check_out
             FROM attendance
             WHERE employee_id = ? AND attendance_date IN (?, ?)
             ORDER BY attendance_date DESC
             FOR UPDATE`,
            [emp.employee_id, todayStr, yesterdayStr]
        );

        if (outWin) {
            const row = rows.find(function (r) { return r.attendance_date === outWin.date; });
            if (!row || !row.check_in) {
                await conn.rollback();
                return res.status(400).json({ error: "Mark In first." });
            }
            if (row.check_out) {
                await conn.rollback();
                return res.status(400).json({ error: "Already checked out." });
            }

            await conn.query(
                "UPDATE attendance SET check_out = ? WHERE attendance_id = ?",
                [dateTimeText(now), row.attendance_id]
            );
            await conn.commit();

            const hours = hoursBetween(new Date(row.check_in), now);
            return res.json({ message: "Checked out. Worked " + hours + " hours." });
        }

        // outside active + 4h grace window: pick the clearest message from recent rows
        const openRow = rows.find(function (r) { return r.check_in && !r.check_out; });
        if (openRow) {
            await conn.rollback();
            return res.status(400).json({ error: "Check-out time has passed, ask your manager." });
        }
        const closedRow = rows.find(function (r) { return r.check_out; });
        if (closedRow) {
            await conn.rollback();
            return res.status(400).json({ error: "Already checked out." });
        }

        await conn.rollback();
        res.status(400).json({ error: "Mark In first." });
    } catch (err) {
        await conn.rollback();
        console.log(err);
        res.status(500).json({ error: "Could not mark check-out." });
    } finally {
        conn.release();
    }
});

// GET /api/attendance/staff?date=YYYY-MM-DD  (admin, manager)
router.get("/staff", bossRoles, async (req, res) => {
    const now = new Date();
    const todayStr = dateText(now);
    const date = req.query.date ? validDate(req.query.date) : todayStr;
    if (!date) {
        return res.status(400).json({ error: "Date must look like 2026-12-05." });
    }

    const isFuture = date > todayStr;

    try {
        const [rows] = await db.query(
            `SELECT e.employee_id, e.name, e.designation,
                    e.shift_id AS emp_shift_id, s.shift_name AS emp_shift_name,
                    s.start_time AS emp_start_time, s.end_time AS emp_end_time,
                    a.attendance_id, a.shift_id AS row_shift_id,
                    rs.shift_name AS row_shift_name,
                    rs.start_time AS row_start_time, rs.end_time AS row_end_time,
                    a.status, a.check_in, a.check_out,
                    DATE_FORMAT(a.check_in, '%d %b %Y, %h:%i %p') AS check_in_text,
                    DATE_FORMAT(a.check_out, '%d %b %Y, %h:%i %p') AS check_out_text,
                    DATE_FORMAT(a.check_in, '%Y-%m-%dT%H:%i') AS check_in_local,
                    DATE_FORMAT(a.check_out, '%Y-%m-%dT%H:%i') AS check_out_local,
                    a.late_minutes, a.marked_by, a.edited_by,
                    DATE_FORMAT(a.edited_at, '%d %b %Y, %h:%i %p') AS edited_at_text,
                    a.note
             FROM employees e
             LEFT JOIN shifts s ON s.shift_id = e.shift_id
             LEFT JOIN attendance a ON a.employee_id = e.employee_id AND a.attendance_date = ?
             LEFT JOIN shifts rs ON rs.shift_id = a.shift_id
             WHERE e.status = 'Active'
             ORDER BY e.name`,
            [date]
        );

        const me = req.session.user;
        const list = [];

        for (const r of rows) {
            // a manager marks themselves with My Attendance, never on the staff page
            if (me.role === "manager" && r.employee_id === me.id) continue;

            const shiftId = r.row_shift_id || r.emp_shift_id;
            const shiftName = r.row_shift_name || r.emp_shift_name;
            const startTime = r.row_start_time || r.emp_start_time;
            const endTime = r.row_end_time || r.emp_end_time;
            const shiftObj = shiftId ? { start_time: startTime, end_time: endTime } : null;

            let state;
            if (r.attendance_id) {
                state = r.status;
            } else if (shiftObj && now > shiftTimes(date, shiftObj).end) {
                state = "Not marked";
            } else {
                state = "Pending";
            }

            const missingCheckout = Boolean(
                r.attendance_id &&
                r.check_in &&
                !r.check_out &&
                shiftObj &&
                now > new Date(shiftTimes(date, shiftObj).end.getTime() + CHECKOUT_GRACE_MS)
            );

            const canEdit = !isFuture && (me.role === "admin" || r.designation !== "Manager");

            list.push({
                employee_id: r.employee_id,
                name: r.name,
                designation: r.designation,
                shift_id: shiftId,
                shift_name: shiftName,
                start_time: startTime ? String(startTime).slice(0, 5) : null,
                end_time: endTime ? String(endTime).slice(0, 5) : null,
                can_edit: canEdit,
                state,
                missing_checkout: missingCheckout,
                status: r.status || null,
                check_in_text: r.check_in_text || null,
                check_out_text: r.check_out_text || null,
                check_in_local: r.check_in_local || null,
                check_out_local: r.check_out_local || null,
                late_minutes: r.attendance_id ? Number(r.late_minutes || 0) : null,
                marked_by: r.marked_by || null,
                edited_by: r.edited_by || null,
                edited_at_text: r.edited_at_text || null,
                note: r.note || null
            });
        }

        res.json({ date, rows: list });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load staff attendance." });
    }
});

// PUT /api/attendance/staff  (admin, manager)
router.put("/staff", bossRoles, async (req, res) => {
    const employeeId = parseInt(req.body.employee_id, 10);
    const date = validDate(req.body.date);
    const status = String(req.body.status || "");
    const arrivalRaw = String(req.body.arrival || "").trim();
    const departureRaw = String(req.body.departure || "").trim();
    const note = String(req.body.note || "").trim();

    if (!Number.isInteger(employeeId) || employeeId <= 0) {
        return res.status(400).json({ error: "Choose an employee." });
    }
    if (!date) {
        return res.status(400).json({ error: "Date must look like 2026-12-05." });
    }

    const now = new Date();
    if (date > dateText(now)) {
        return res.status(400).json({ error: "Cannot mark attendance for a future date." });
    }
    if (!VALID_STATUSES.includes(status)) {
        return res.status(400).json({ error: "Choose a valid attendance status." });
    }
    if (note.length > 200) {
        return res.status(400).json({ error: "Note must be 200 characters or less." });
    }

    let arrivalDate = null;
    if (arrivalRaw !== "") {
        arrivalDate = parseDateTimeLocal(arrivalRaw);
        if (!arrivalDate) return res.status(400).json({ error: "Arrival date and time is invalid." });
        if (arrivalDate > now) return res.status(400).json({ error: "Arrival time cannot be in the future." });
    }

    let departureDate = null;
    if (departureRaw !== "") {
        departureDate = parseDateTimeLocal(departureRaw);
        if (!departureDate) return res.status(400).json({ error: "Departure date and time is invalid." });
        if (departureDate > now) return res.status(400).json({ error: "Departure time cannot be in the future." });
    }

    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        const target = await loadMyShift(employeeId, conn);
        if (!target || target.status !== "Active") {
            await conn.rollback();
            return res.status(404).json({ error: "Active employee not found." });
        }

        const me = req.session.user;
        if (target.designation === "Manager" && me.role !== "admin") {
            await conn.rollback();
            return res.status(403).json({ error: "Only an admin can change a Manager." });
        }
        if (me.role === "manager" && target.employee_id === me.id) {
            await conn.rollback();
            return res.status(400).json({ error: "Use My Attendance to mark your own attendance." });
        }
        if (!target.shift_id) {
            await conn.rollback();
            return res.status(400).json({ error: "Assign a shift to this employee first." });
        }

        const [existingRows] = await conn.query(
            "SELECT * FROM attendance WHERE employee_id = ? AND attendance_date = ? FOR UPDATE",
            [employeeId, date]
        );

        // existing rows keep their stored shift_id; new rows use the employee's current shift
        let rowShift = target;
        if (existingRows.length > 0 && existingRows[0].shift_id !== target.shift_id) {
            const [sRows] = await conn.query("SELECT * FROM shifts WHERE shift_id = ?", [existingRows[0].shift_id]);
            if (sRows.length > 0) rowShift = sRows[0];
        }

        const sTimes = shiftTimes(date, rowShift);
        const minArr = new Date(sTimes.start.getTime() - ARRIVAL_WINDOW_MS);
        const maxArr = new Date(sTimes.start.getTime() + ARRIVAL_WINDOW_MS);
        const isPresentOrLate = status === "Present" || status === "Late";

        if (existingRows.length === 0) {
            let finalStatus = status;
            let finalLate = 0;
            let checkInDate = null;

            if (isPresentOrLate && arrivalDate) {
                if (arrivalDate < minArr || arrivalDate > maxArr) {
                    await conn.rollback();
                    return res.status(400).json({
                        error: "Arrival must be within 12 hours before or after the shift start."
                    });
                }
                const info = lateInfo(arrivalDate, sTimes.start, rowShift.grace_minutes);
                finalStatus = info.status;
                finalLate = info.late_minutes;
                checkInDate = arrivalDate;
            }

            if (departureDate) {
                if (!checkInDate) {
                    await conn.rollback();
                    return res.status(400).json({ error: "Departure requires an arrival time." });
                }
                if (departureDate <= checkInDate) {
                    await conn.rollback();
                    return res.status(400).json({ error: "Departure must be after arrival." });
                }
            }

            await conn.query(
                `INSERT INTO attendance
                 (employee_id, shift_id, attendance_date, check_in, check_out,
                  late_minutes, status, marked_by, note)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    employeeId,
                    target.shift_id,
                    date,
                    checkInDate ? dateTimeText(checkInDate) : null,
                    departureDate ? dateTimeText(departureDate) : null,
                    finalLate,
                    finalStatus,
                    me.name,
                    note || null
                ]
            );
        } else {
            const ex = existingRows[0];
            // original check_in and late_minutes are never overwritten once check_in is set
            let nextCheckIn = ex.check_in ? new Date(ex.check_in) : null;
            let nextLate = Number(ex.late_minutes || 0);
            let nextStatus = status;

            if (!nextCheckIn && isPresentOrLate && arrivalDate) {
                if (arrivalDate < minArr || arrivalDate > maxArr) {
                    await conn.rollback();
                    return res.status(400).json({
                        error: "Arrival must be within 12 hours before or after the shift start."
                    });
                }
                const info = lateInfo(arrivalDate, sTimes.start, rowShift.grace_minutes);
                nextCheckIn = arrivalDate;
                nextLate = info.late_minutes;
                nextStatus = info.status;
            }

            let nextCheckOut = ex.check_out ? new Date(ex.check_out) : null;
            if (departureDate) {
                if (!nextCheckIn) {
                    await conn.rollback();
                    return res.status(400).json({ error: "Departure requires an arrival time." });
                }
                if (departureDate <= nextCheckIn) {
                    await conn.rollback();
                    return res.status(400).json({ error: "Departure must be after arrival." });
                }
                nextCheckOut = departureDate;
            }

            await conn.query(
                `UPDATE attendance
                 SET status = ?, check_in = ?, check_out = ?, late_minutes = ?,
                     note = ?, edited_by = ?, edited_at = NOW()
                 WHERE attendance_id = ?`,
                [
                    nextStatus,
                    nextCheckIn ? dateTimeText(nextCheckIn) : null,
                    nextCheckOut ? dateTimeText(nextCheckOut) : null,
                    nextLate,
                    note || null,
                    me.name,
                    ex.attendance_id
                ]
            );
        }

        await conn.commit();
        res.json({ message: "Saved." });
    } catch (err) {
        await conn.rollback();
        console.log(err);
        res.status(500).json({ error: "Could not save attendance." });
    } finally {
        conn.release();
    }
});

// GET /api/attendance/summary?month=YYYY-MM  (admin, manager)
router.get("/summary", bossRoles, async (req, res) => {
    const parsedMonth = parseMonth(req.query.month, new Date());
    if (!parsedMonth) {
        return res.status(400).json({ error: "Month must look like 2026-12." });
    }

    try {
        const isManager = req.session.user.role === "manager";
        const managerFilter = isManager ? " AND e.designation <> 'Manager'" : "";

        const [rows] = await db.query(
            `SELECT e.employee_id, e.name, e.designation, e.status AS employee_status,
                    s.shift_name,
                    COALESCE(SUM(a.status = 'Present'), 0) AS present,
                    COALESCE(SUM(a.status = 'Late'), 0) AS late,
                    COALESCE(SUM(a.status = 'Half Day'), 0) AS half_day,
                    COALESCE(SUM(a.status = 'Absent'), 0) AS absent,
                    COALESCE(SUM(a.status = 'On Leave'), 0) AS on_leave,
                    COALESCE(SUM(a.late_minutes), 0) AS total_late_minutes,
                    COALESCE(SUM(TIMESTAMPDIFF(MINUTE, a.check_in, a.check_out)), 0) AS total_minutes
             FROM employees e
             LEFT JOIN shifts s ON s.shift_id = e.shift_id
             LEFT JOIN attendance a
                 ON a.employee_id = e.employee_id
                AND a.attendance_date BETWEEN ? AND ?
             WHERE (
                 e.status = 'Active'
                 OR EXISTS (
                     SELECT 1 FROM attendance a2
                     WHERE a2.employee_id = e.employee_id
                       AND a2.attendance_date BETWEEN ? AND ?
                 )
             )${managerFilter}
             GROUP BY e.employee_id, e.name, e.designation, e.status, s.shift_name
             ORDER BY e.status, e.name`,
            [parsedMonth.start, parsedMonth.end, parsedMonth.start, parsedMonth.end]
        );

        const list = rows.map(function (r) {
            return {
                employee_id: r.employee_id,
                name: r.name,
                designation: r.designation,
                employee_status: r.employee_status,
                shift_name: r.shift_name,
                present: Number(r.present || 0),
                late: Number(r.late || 0),
                half_day: Number(r.half_day || 0),
                absent: Number(r.absent || 0),
                on_leave: Number(r.on_leave || 0),
                total_late_minutes: Number(r.total_late_minutes || 0),
                total_hours: Math.round((Number(r.total_minutes || 0) / 60) * 100) / 100
            };
        });

        res.json({ month: parsedMonth.month, rows: list });
    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Could not load attendance summary." });
    }
});

module.exports = router;
