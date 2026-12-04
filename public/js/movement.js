const guestRows = document.getElementById("guestRows");
const guestSearch = document.getElementById("guestSearch");

let guests = [];

function guestRow(g) {
    const inside = g.state === "In";

    const action =
        '<button class="btn ' + (inside ? "btn-danger" : "btn-gold") + ' btn-sm" data-booking="' +
        Number(g.booking_id) + '" data-dir="' + (inside ? "Out" : "In") + '">' +
        (inside ? "Mark OUT" : "Mark IN") + "</button>";

    return (
        "<tr>" +
            "<td>" + Number(g.booking_id) + "</td>" +
            "<td>" + escapeHtml(g.customer_name) + "</td>" +
            "<td>" + escapeHtml(g.room_number) + "</td>" +
            "<td>" + escapeHtml(g.check_in) + " &rarr; " + escapeHtml(g.check_out) + "</td>" +
            '<td><span class="badge badge-' + (inside ? "in" : "out") + '">' + (inside ? "In hotel" : "Out") + "</span></td>" +
            "<td>" + action + "</td>" +
        "</tr>"
    );
}

function showGuests() {
    const text = guestSearch.value.trim().toLowerCase();

    const list = guests.filter(function (g) {
        return !text ||
            g.customer_name.toLowerCase().includes(text) ||
            String(g.room_number).toLowerCase().includes(text) ||
            String(g.booking_id) === text;
    });

    guestRows.innerHTML = list.length === 0
        ? '<tr><td colspan="6" class="empty">No confirmed guests found.</td></tr>'
        : list.map(guestRow).join("");
}

async function loadGuests() {
    try {
        const response = await fetch("/api/access/guests");
        if (!response.ok) return; // guard.js redirects if not allowed
        guests = await response.json();
        showGuests();
    } catch (err) {
        guestRows.innerHTML = '<tr><td colspan="6" class="empty">Could not load guests.</td></tr>';
    }
}

// one click handler for the Mark IN / Mark OUT buttons
guestRows.addEventListener("click", async function (e) {
    const btn = e.target.closest("button[data-booking]");
    if (!btn) return;

    btn.disabled = true;
    try {
        const response = await fetch("/api/access/guest", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                booking_id: Number(btn.dataset.booking),
                direction: btn.dataset.dir
            })
        });
        const data = await response.json();
        if (!response.ok) alert(data.error || "Could not save.");
    } catch (err) {
        alert("Could not reach the server.");
    }
    loadGuests();
});

guestSearch.addEventListener("input", showGuests);

loadGuests();