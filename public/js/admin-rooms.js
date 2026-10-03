const rows = document.getElementById("roomRows");
const panel = document.getElementById("panel");

const numberInput = document.getElementById("roomNumber");
const typeSelect = document.getElementById("roomType");
const floorInput = document.getElementById("roomFloor");
const statusSelect = document.getElementById("roomStatus");

let rooms = [];
let filter = "all";
let editingId = null;
let myRole = "";
let canWrite = false;

function rowHtml(r) {
    let actions = "-";

    if (canWrite) {
        actions = '<button class="btn btn-outline-dark btn-sm" data-edit="' + r.room_id + '">Edit</button>';

        // Occupied rooms change only through check-out
        if (r.status === "Available") {
            actions += '<button class="btn btn-danger btn-sm" data-status="Maintenance" data-id="' + r.room_id + '">Maintenance</button>';
        } else if (r.status === "Maintenance") {
            actions += '<button class="btn btn-gold btn-sm" data-status="Available" data-id="' + r.room_id + '">Make Available</button>';
        }

        // only an admin deletes, and only a room that never had a booking
        if (myRole === "admin" && Number(r.booking_count) === 0) {
            actions += '<button class="btn btn-danger btn-sm" data-delete="' + r.room_id + '">Delete</button>';
        }
    }

    return (
        "<tr>" +
            "<td><strong>" + escapeHtml(r.room_number) + "</strong></td>" +
            "<td>" + escapeHtml(r.type_name) + "</td>" +
            "<td>" + r.floor + "</td>" +
            "<td>" + rupees(r.price_per_night) + "</td>" +
            '<td><span class="badge badge-' + r.status.toLowerCase() + '">' + r.status + "</span></td>" +
            "<td>" + actions + "</td>" +
        "</tr>"
    );
}

function showRooms() {
    const list = filter === "all" ? rooms : rooms.filter(function (r) { return r.status === filter; });
    rows.innerHTML = list.length === 0
        ? '<tr><td colspan="6" class="empty">No rooms found.</td></tr>'
        : list.map(rowHtml).join("");
}

async function loadRooms() {
    try {
        const response = await fetch("/api/rooms");
        if (!response.ok) return; // guard.js redirects if not allowed
        rooms = await response.json();
        showRooms();
    } catch (err) {
        rows.innerHTML = '<tr><td colspan="6" class="empty">Could not load rooms.</td></tr>';
    }
}

function openForm(r) {
    editingId = r ? r.room_id : null;
    document.getElementById("msg").className = "form-message";
    document.getElementById("formTitle").textContent = r ? "Edit Room" : "Add Room";

    numberInput.value = r ? r.room_number : "";
    typeSelect.value = r ? r.room_type_id : typeSelect.options[0].value;
    floorInput.value = r ? r.floor : "";

    // the status of an existing room changes with the table buttons, not here
    document.getElementById("statusField").style.display = r ? "none" : "flex";

    panel.style.display = "block";
    panel.scrollIntoView({ behavior: "smooth" });
}

async function init() {
    myRole = await currentRole();
    canWrite = myRole === "admin" || myRole === "manager";

    // receptionists can only look at the rooms
    if (canWrite) {
        document.getElementById("addBtn").style.display = "inline-block";

        try {
            const response = await fetch("/api/room-types");
            const types = await response.json();
            typeSelect.innerHTML = types.map(function (t) {
                return '<option value="' + t.room_type_id + '">' + escapeHtml(t.type_name) + "</option>";
            }).join("");
        } catch (err) {
            typeSelect.innerHTML = "";
        }
    }

    document.getElementById("addBtn").addEventListener("click", function () { openForm(null); });
    document.getElementById("cancelBtn").addEventListener("click", function () { panel.style.display = "none"; });

    document.getElementById("saveBtn").addEventListener("click", async function () {
        const button = this;
        button.disabled = true;

        const data = {
            room_number: numberInput.value,
            room_type_id: typeSelect.value,
            floor: floorInput.value,
            status: statusSelect.value
        };

        try {
            const result = editingId
                ? await sendJson("/api/rooms/" + editingId, "PUT", data)
                : await sendJson("/api/rooms", "POST", data);

            if (result.ok) {
                panel.style.display = "none";
                alert(result.body.message);
                loadRooms();
            } else {
                showMsg("msg", result.body.error || "Could not save.", "error-box");
            }
        } catch (err) {
            showMsg("msg", "Could not reach the server.", "error-box");
        }
        button.disabled = false;
    });

    rows.addEventListener("click", async function (e) {
        const edit = e.target.closest("button[data-edit]");
        const status = e.target.closest("button[data-status]");
        const del = e.target.closest("button[data-delete]");

        if (edit) {
            openForm(rooms.find(function (r) { return String(r.room_id) === edit.dataset.edit; }));
        }

        if (status) {
            try {
                const result = await sendJson("/api/rooms/" + status.dataset.id + "/status", "PUT", { status: status.dataset.status });
                alert(result.body.message || result.body.error);
            } catch (err) {
                alert("Could not reach the server.");
            }
            loadRooms();
        }

        if (del) {
            if (!confirm("Delete this room?")) return;
            try {
                const result = await sendJson("/api/rooms/" + del.dataset.delete, "DELETE");
                alert(result.body.message || result.body.error);
            } catch (err) {
                alert("Could not reach the server.");
            }
            loadRooms();
        }
    });

    document.getElementById("tabs").addEventListener("click", function (e) {
        const tab = e.target.closest(".tab");
        if (!tab) return;
        document.querySelectorAll("#tabs .tab").forEach(function (t) { t.classList.remove("active"); });
        tab.classList.add("active");
        filter = tab.dataset.filter;
        showRooms();
    });

    loadRooms();
}

init();