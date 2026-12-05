const rows = document.getElementById("bookingRows");
const limit = rows ? Number(rows.dataset.limit || 0) : 0;

let allBookings = [];
let currentFilter = "all";

// the status shown to staff (checked-in comes from the recorded check-in
// stamp on the booking, worked out by the server)
function stateOf(b) {
    return Number(b.checked_in) ? "Checked-in" : b.booking_status;
}

// buttons depend on the state
function actionButtons(b) {
    const state = stateOf(b);
    const id = b.booking_id;

    if (state === "Pending") {
        return '<button class="btn btn-gold btn-sm" data-action="confirm" data-id="' + id + '">Confirm</button>' +
               '<button class="btn btn-danger btn-sm" data-action="staff-cancel" data-id="' + id + '">Reject</button>';
    }
    if (state === "Confirmed") {
        return '<button class="btn btn-gold btn-sm" data-action="checkin" data-id="' + id + '">Check-in</button>' +
               '<button class="btn btn-danger btn-sm" data-action="staff-cancel" data-id="' + id + '">Cancel</button>';
    }
    if (state === "Checked-in") {
        return '<button class="btn btn-gold btn-sm" data-action="checkout" data-id="' + id + '"' +
               (Number(b.early_checkout) ? ' data-early="1" data-checkout="' + escapeHtml(b.check_out) + '"' : "") +
               '>Check-out</button>';
    }
    return "-";
}

// the moment staff checked the guest in / out, as recorded on the booking
// (backfilled bookings have no staff name, but they do have a date)
function stampNote(b) {
    const bits = [];
    if (b.checked_in_at_text) bits.push("Checked in " + b.checked_in_at_text);
    if (b.checked_out_at_text) bits.push("Checked out " + b.checked_out_at_text);
    if (bits.length === 0) return "";
    return "<br><small>" + bits.map(escapeHtml).join("<br>") + "</small>";
}

function bookingRow(b) {
    const state = stateOf(b);
    return (
        "<tr>" +
            "<td>" + b.booking_id + "</td>" +
            "<td>" + escapeHtml(b.customer_name) + "<br><small>" + escapeHtml(b.phone || "") + "</small></td>" +
            "<td>" + escapeHtml(b.type_name) + "<br><small>Room " + escapeHtml(b.room_number) + "</small></td>" +
            "<td>" + b.check_in + " &rarr; " + b.check_out + "<br><small>" + b.nights + (b.nights === 1 ? " night" : " nights") + "</small></td>" +
            "<td>" + rupees(b.total) + "</td>" +
            '<td><span class="badge badge-' + state.toLowerCase() + '">' + state + "</span>" + stampNote(b) + "</td>" +
            "<td>" + actionButtons(b) + "</td>" +
        "</tr>"
    );
}

function showBookings() {
    if (!rows) return;

    let list = allBookings;
    if (currentFilter !== "all") {
        list = list.filter(function (b) { return stateOf(b) === currentFilter; });
    }
    if (limit) list = list.slice(0, limit);

    rows.innerHTML = list.length === 0
        ? '<tr><td colspan="7" class="empty">No bookings found.</td></tr>'
        : list.map(bookingRow).join("");
}

async function loadBookings() {
    if (!rows) return;
    try {
        const response = await fetch("/api/bookings");
        if (!response.ok) return; // guard.js redirects if not allowed
        allBookings = await response.json();
        showBookings();
    } catch (err) {
        rows.innerHTML = '<tr><td colspan="7" class="empty">Could not load bookings.</td></tr>';
    }
}

async function loadStats() {
    if (!document.getElementById("stPending")) return;
    try {
        const response = await fetch("/api/bookings/stats");
        if (!response.ok) return;
        const s = await response.json();
        document.getElementById("stPending").textContent = s.pending;
        document.getElementById("stArrivals").textContent = s.arrivals;
        document.getElementById("stInHouse").textContent = s.in_house;
        document.getElementById("stDepartures").textContent = s.departures;
        document.getElementById("stFree").textContent = s.rooms_free;
    } catch (err) {
        // leave the dashes
    }
}

// one click handler for every button in the table
if (rows) {
    rows.addEventListener("click", async function (e) {
        const btn = e.target.closest("button[data-action]");
        if (!btn) return;

        const action = btn.dataset.action;
        if (action === "staff-cancel" && !confirm("Cancel this booking?")) return;
        if (action === "checkout" && btn.dataset.early === "1") {
            if (!confirm("Guest is booked until " + btn.dataset.checkout + ". Check out early?")) return;
        }

        btn.disabled = true;
        try {
            const response = await fetch("/api/bookings/" + btn.dataset.id + "/" + action, { method: "PUT" });
            const data = await response.json();
            alert(data.message || data.error);
        } catch (err) {
            alert("Could not reach the server.");
        }
        loadBookings();
        loadStats();
    });
}

// filter tabs (bookings page only)
const tabs = document.getElementById("tabs");
if (tabs) {
    tabs.addEventListener("click", function (e) {
        const tab = e.target.closest(".tab");
        if (!tab) return;
        tabs.querySelectorAll(".tab").forEach(function (t) { t.classList.remove("active"); });
        tab.classList.add("active");
        currentFilter = tab.dataset.filter;
        showBookings();
    });
}

loadBookings();
loadStats();