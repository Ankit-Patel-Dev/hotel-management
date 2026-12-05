const shiftText = document.getElementById("shiftText");
const todayDateText = document.getElementById("todayDateText");
const markInBtn = document.getElementById("markInBtn");
const markOutBtn = document.getElementById("markOutBtn");
const todayMsg = document.getElementById("todayMsg");
const attMonth = document.getElementById("attMonth");
const attRows = document.getElementById("attRows");

function currentMonthValue() {
    const now = new Date();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    return now.getFullYear() + "-" + m;
}

// "14:00" -> "02:00 PM"
function format12(hhmm) {
    if (!hhmm) return "";
    const parts = String(hhmm).split(":").map(Number);
    const h24 = parts[0];
    const mi = String(parts[1] || 0).padStart(2, "0");
    const period = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return String(h12).padStart(2, "0") + ":" + mi + " " + period;
}

function statusBadge(status) {
    const cls = "badge-" + String(status || "").toLowerCase().replace(/ /g, "-");
    return '<span class="badge ' + cls + '">' + escapeHtml(status) + "</span>";
}

function delayTag(lateMinutes) {
    const mins = Number(lateMinutes || 0);
    if (mins > 60) return '<span class="att-warn">needs review</span>';
    if (mins > 30) return '<span class="att-warn">major delay</span>';
    return "";
}

function renderToday(data) {
    const s = data.shift;
    const t = data.today;

    shiftText.textContent = s
        ? s.shift_name + " " + format12(s.start_time) + " - " + format12(s.end_time)
        : "No shift assigned";
    todayDateText.textContent = "Shift date: " + (t.date || "-");

    if (t.can_mark_in) {
        markInBtn.disabled = false;
        markInBtn.textContent = "Mark In";
    } else if (t.row && t.row.check_in_time) {
        markInBtn.disabled = true;
        const detail = t.row.status === "Late"
            ? "Late " + t.row.late_minutes + " min"
            : t.row.status;
        markInBtn.textContent = "Marked at " + t.row.check_in_time + " - " + detail;
    } else {
        markInBtn.disabled = true;
        markInBtn.textContent = t.row ? t.row.status : "Mark In";
    }

    if (t.can_mark_out) {
        markOutBtn.style.display = "inline-block";
        markOutBtn.disabled = false;
        markOutBtn.textContent = "Mark Out";
    } else if (t.row && t.row.check_out_text) {
        markOutBtn.style.display = "inline-block";
        markOutBtn.disabled = true;
        const hrs = t.row.working_hours !== null ? t.row.working_hours : 0;
        markOutBtn.textContent = "Worked " + hrs + " hours";
    } else {
        markOutBtn.style.display = "none";
        markOutBtn.disabled = true;
    }

    todayMsg.textContent = t.message || "";
}

function rowHtml(r) {
    const parts = [];
    if (r.note) parts.push(escapeHtml(r.note));
    if (r.edited_by) parts.push("<small>edited by " + escapeHtml(r.edited_by) + "</small>");
    const noteHtml = parts.length ? parts.join("<br>") : "-";

    return (
        "<tr>" +
            "<td>" + escapeHtml(r.attendance_date) + "</td>" +
            "<td>" + escapeHtml(r.shift_name) + "</td>" +
            "<td>" + statusBadge(r.status) + delayTag(r.late_minutes) + "</td>" +
            "<td>" + escapeHtml(r.check_in_text || "-") + "</td>" +
            "<td>" + escapeHtml(r.check_out_text || "-") + "</td>" +
            "<td>" + Number(r.late_minutes || 0) + "</td>" +
            "<td>" + (r.working_hours !== null ? r.working_hours : "-") + "</td>" +
            "<td>" + noteHtml + "</td>" +
        "</tr>"
    );
}

async function loadMyAttendance() {
    const month = attMonth.value || currentMonthValue();
    try {
        const response = await fetch("/api/attendance/me?month=" + encodeURIComponent(month));
        if (!response.ok) return; // guard.js redirects if not allowed
        const data = await response.json();

        renderToday(data);

        document.getElementById("stPresent").textContent = data.summary.present;
        document.getElementById("stLate").textContent = data.summary.late;
        document.getElementById("stHalfDay").textContent = data.summary.half_day;
        document.getElementById("stAbsent").textContent = data.summary.absent;
        document.getElementById("stOnLeave").textContent = data.summary.on_leave;
        document.getElementById("stLateMin").textContent = data.summary.total_late_minutes;

        attRows.innerHTML = data.rows.length === 0
            ? '<tr><td colspan="8" class="empty">No attendance records for this month.</td></tr>'
            : data.rows.map(rowHtml).join("");
    } catch (err) {
        attRows.innerHTML = '<tr><td colspan="8" class="empty">Could not load attendance.</td></tr>';
    }
}

async function postMark(url, btn) {
    btn.disabled = true;
    try {
        const response = await fetch(url, { method: "POST" });
        const data = await response.json().catch(function () { return {}; });
        alert(data.message || data.error || "Could not update attendance.");
    } catch (err) {
        alert("Could not reach the server.");
    }
    await loadMyAttendance();
}

attMonth.value = currentMonthValue();
attMonth.addEventListener("change", loadMyAttendance);
markInBtn.addEventListener("click", function () { postMark("/api/attendance/me/in", markInBtn); });
markOutBtn.addEventListener("click", function () { postMark("/api/attendance/me/out", markOutBtn); });

loadMyAttendance();
