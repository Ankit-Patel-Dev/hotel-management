const staffDate = document.getElementById("staffDate");
const shiftFilter = document.getElementById("shiftFilter");
const staffRows = document.getElementById("staffRows");

const editPanel = document.getElementById("editPanel");
const editMessage = document.getElementById("editMessage");
const editEmpName = document.getElementById("editEmpName");
const editStatus = document.getElementById("editStatus");
const editArrival = document.getElementById("editArrival");
const editArrivalHint = document.getElementById("editArrivalHint");
const editDeparture = document.getElementById("editDeparture");
const editNote = document.getElementById("editNote");
const editSave = document.getElementById("editSave");

const summaryMonth = document.getElementById("summaryMonth");
const summaryRows = document.getElementById("summaryRows");
const printMonth = document.getElementById("printMonth");
const printSummaryBtn = document.getElementById("printSummaryBtn");

let dailyList = [];
let editingRow = null;

function pad2(n) {
    return String(n).padStart(2, "0");
}

function todayValue() {
    const now = new Date();
    return now.getFullYear() + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate());
}

function currentMonthValue() {
    return todayValue().slice(0, 7);
}

function nowLocalValue() {
    const now = new Date();
    return todayValue() + "T" + pad2(now.getHours()) + ":" + pad2(now.getMinutes());
}

function statusBadge(status) {
    const cls = "badge-" + String(status || "").toLowerCase().replace(/ /g, "-");
    return '<span class="badge ' + cls + '">' + escapeHtml(status) + "</span>";
}

function showEditMsg(text, type) {
    editMessage.className = "form-message " + type;
    editMessage.textContent = text;
}

function renderDaily() {
    const selectedShift = shiftFilter.value;
    const list = selectedShift === "all"
        ? dailyList
        : dailyList.filter(function (r) { return r.shift_name === selectedShift; });

    if (list.length === 0) {
        staffRows.innerHTML = '<tr><td colspan="8" class="empty">No active staff match this filter.</td></tr>';
        return;
    }

    staffRows.innerHTML = list.map(function (r) {
        const missingTag = r.missing_checkout
            ? '<span class="att-warn">Missing check-out</span>'
            : "";

        let markedHtml = escapeHtml(r.marked_by || "-");
        if (r.edited_by) {
            markedHtml += "<br><small>edited by " + escapeHtml(r.edited_by) + "</small>";
        }

        let actionHtml = "-";
        if (r.can_edit) {
            actionHtml = '<button class="btn btn-outline-dark btn-sm" data-mark="' + r.employee_id + '">Mark / Edit</button>';
        } else if (r.designation === "Manager") {
            actionHtml = "<small>Admin only</small>";
        }

        return (
            "<tr>" +
                "<td>" + escapeHtml(r.name) + "<br><small>" + escapeHtml(r.designation) + "</small></td>" +
                "<td>" + escapeHtml(r.shift_name || "-") + "</td>" +
                "<td>" + statusBadge(r.state) + missingTag + "</td>" +
                "<td>" + escapeHtml(r.check_in_text || "-") + "</td>" +
                "<td>" + escapeHtml(r.check_out_text || "-") + "</td>" +
                "<td>" + (r.late_minutes !== null ? r.late_minutes : "-") + "</td>" +
                "<td>" + markedHtml + "</td>" +
                "<td>" + actionHtml + "</td>" +
            "</tr>"
        );
    }).join("");
}

async function loadDaily() {
    const date = staffDate.value || todayValue();
    try {
        const response = await fetch("/api/attendance/staff?date=" + encodeURIComponent(date));
        if (!response.ok) return; // guard.js redirects if not allowed
        const data = await response.json();
        dailyList = data.rows || [];
        renderDaily();
    } catch (err) {
        staffRows.innerHTML = '<tr><td colspan="8" class="empty">Could not load staff attendance.</td></tr>';
    }
}

function openEdit(emp) {
    editingRow = emp;
    editMessage.className = "form-message";
    editMessage.textContent = "";

    const date = staffDate.value || todayValue();
    editEmpName.textContent = emp.name + " (" + emp.designation + ") — " + (emp.shift_name || "No shift") + " on " + date;
    editStatus.value = emp.status || "Present";

    if (emp.check_in_local) {
        editArrival.value = emp.check_in_local;
        editArrival.disabled = true;
        editArrivalHint.textContent = "Original check-in time is kept.";
    } else {
        editArrival.disabled = false;
        editArrivalHint.textContent = "";
        if (date === todayValue()) {
            editArrival.value = nowLocalValue();
        } else {
            editArrival.value = emp.start_time ? date + "T" + emp.start_time : "";
        }
    }

    editDeparture.value = emp.check_out_local || "";
    editNote.value = emp.note || "";

    editPanel.style.display = "block";
    editPanel.scrollIntoView({ behavior: "smooth" });
}

function closeEdit() {
    editingRow = null;
    editPanel.style.display = "none";
}

async function saveEdit() {
    if (!editingRow) return;
    editSave.disabled = true;

    const payload = {
        employee_id: editingRow.employee_id,
        date: staffDate.value || todayValue(),
        status: editStatus.value,
        arrival: editArrival.disabled ? "" : editArrival.value,
        departure: editDeparture.value,
        note: editNote.value
    };

    try {
        const response = await fetch("/api/attendance/staff", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        const body = await response.json().catch(function () { return {}; });

        if (response.ok) {
            closeEdit();
            alert(body.message || "Saved.");
            loadDaily();
            loadSummary();
        } else {
            showEditMsg(body.error || "Could not save attendance.", "error-box");
        }
    } catch (err) {
        showEditMsg("Could not reach the server.", "error-box");
    }
    editSave.disabled = false;
}

async function loadSummary() {
    const month = summaryMonth.value || currentMonthValue();
    printMonth.textContent = "Month: " + month;

    try {
        const response = await fetch("/api/attendance/summary?month=" + encodeURIComponent(month));
        if (!response.ok) return;
        const data = await response.json();
        const list = data.rows || [];

        summaryRows.innerHTML = list.length === 0
            ? '<tr><td colspan="10" class="empty">No attendance data for this month.</td></tr>'
            : list.map(function (r) {
                const termTag = r.employee_status === "Terminated"
                    ? ' <small style="color:#8e271c">(Terminated)</small>'
                    : "";
                return (
                    "<tr>" +
                        "<td>" + escapeHtml(r.name) + termTag + "</td>" +
                        "<td>" + escapeHtml(r.designation) + "</td>" +
                        "<td>" + escapeHtml(r.shift_name || "-") + "</td>" +
                        "<td>" + r.present + "</td>" +
                        "<td>" + r.late + "</td>" +
                        "<td>" + r.half_day + "</td>" +
                        "<td>" + r.absent + "</td>" +
                        "<td>" + r.on_leave + "</td>" +
                        "<td>" + r.total_late_minutes + "</td>" +
                        "<td>" + r.total_hours + "</td>" +
                    "</tr>"
                );
            }).join("");
    } catch (err) {
        summaryRows.innerHTML = '<tr><td colspan="10" class="empty">Could not load monthly summary.</td></tr>';
    }
}

staffDate.value = todayValue();
staffDate.max = todayValue();
summaryMonth.value = currentMonthValue();

staffDate.addEventListener("change", function () {
    closeEdit();
    loadDaily();
});
shiftFilter.addEventListener("change", renderDaily);
summaryMonth.addEventListener("change", loadSummary);

document.getElementById("editCancel").addEventListener("click", closeEdit);
editSave.addEventListener("click", saveEdit);

staffRows.addEventListener("click", function (e) {
    const btn = e.target.closest("button[data-mark]");
    if (!btn) return;
    const emp = dailyList.find(function (r) { return String(r.employee_id) === btn.dataset.mark; });
    if (emp) openEdit(emp);
});

printSummaryBtn.addEventListener("click", function () {
    printMonth.textContent = "Month: " + (summaryMonth.value || currentMonthValue());
    document.body.classList.add("printing-attendance");
    window.print();
});

window.addEventListener("afterprint", function () {
    document.body.classList.remove("printing-attendance");
});

loadDaily();
loadSummary();
