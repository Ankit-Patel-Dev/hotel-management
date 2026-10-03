const rows = document.getElementById("typeRows");
const panel = document.getElementById("panel");

const nameInput = document.getElementById("typeName");
const priceInput = document.getElementById("typePrice");
const capacityInput = document.getElementById("typeCapacity");
const descInput = document.getElementById("typeDesc");

let types = [];
let editingId = null;

function rowHtml(t) {
    // delete is offered only when no room uses this type
    const del = Number(t.room_count) === 0
        ? '<button class="btn btn-danger btn-sm" data-delete="' + t.room_type_id + '">Delete</button>'
        : "";

    return (
        "<tr>" +
            "<td>" + t.room_type_id + "</td>" +
            "<td><strong>" + escapeHtml(t.type_name) + "</strong><br><small>" + escapeHtml(t.description || "") + "</small></td>" +
            "<td>" + rupees(t.price_per_night) + "</td>" +
            "<td>" + t.capacity + "</td>" +
            "<td>" + t.room_count + "</td>" +
            '<td><button class="btn btn-outline-dark btn-sm" data-edit="' + t.room_type_id + '">Edit</button>' + del + "</td>" +
        "</tr>"
    );
}

async function loadTypes() {
    try {
        const response = await fetch("/api/room-types");
        if (!response.ok) return; // guard.js redirects if not allowed
        types = await response.json();
        rows.innerHTML = types.length === 0
            ? '<tr><td colspan="6" class="empty">No room types yet.</td></tr>'
            : types.map(rowHtml).join("");
    } catch (err) {
        rows.innerHTML = '<tr><td colspan="6" class="empty">Could not load room types.</td></tr>';
    }
}

function openForm(t) {
    editingId = t ? t.room_type_id : null;
    document.getElementById("msg").className = "form-message";
    document.getElementById("formTitle").textContent = t ? "Edit Room Type" : "Add Room Type";

    nameInput.value = t ? t.type_name : "";
    priceInput.value = t ? t.price_per_night : "";
    capacityInput.value = t ? t.capacity : "";
    descInput.value = t ? (t.description || "") : "";

    panel.style.display = "block";
    panel.scrollIntoView({ behavior: "smooth" });
}

document.getElementById("addBtn").addEventListener("click", function () { openForm(null); });
document.getElementById("cancelBtn").addEventListener("click", function () { panel.style.display = "none"; });

document.getElementById("saveBtn").addEventListener("click", async function () {
    const button = this;
    button.disabled = true;

    const data = {
        type_name: nameInput.value,
        price_per_night: priceInput.value,
        capacity: capacityInput.value,
        description: descInput.value
    };

    try {
        const result = editingId
            ? await sendJson("/api/room-types/" + editingId, "PUT", data)
            : await sendJson("/api/room-types", "POST", data);

        if (result.ok) {
            panel.style.display = "none";
            alert(result.body.message);
            loadTypes();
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
    const del = e.target.closest("button[data-delete]");

    if (edit) {
        openForm(types.find(function (t) { return String(t.room_type_id) === edit.dataset.edit; }));
    }
    if (del) {
        if (!confirm("Delete this room type?")) return;
        try {
            const result = await sendJson("/api/room-types/" + del.dataset.delete, "DELETE");
            alert(result.body.message || result.body.error);
        } catch (err) {
            alert("Could not reach the server.");
        }
        loadTypes();
    }
});

loadTypes();