const rows = document.getElementById("svcRows");
const panel = document.getElementById("panel");

const nameInput = document.getElementById("svcName");
const priceInput = document.getElementById("svcPrice");
const statusInput = document.getElementById("svcStatus");
const descInput = document.getElementById("svcDesc");

let services = [];
let editingId = null;

function rowHtml(s) {
    return (
        "<tr>" +
            "<td>" + s.service_id + "</td>" +
            "<td><strong>" + escapeHtml(s.service_name) + "</strong><br><small>" + escapeHtml(s.description || "") + "</small></td>" +
            "<td>" + rupees(s.price) + "</td>" +
            '<td><span class="badge badge-' + s.status.toLowerCase() + '">' + s.status + "</span></td>" +
            '<td><button class="btn btn-outline-dark btn-sm" data-edit="' + s.service_id + '">Edit</button>' +
            '<button class="btn btn-danger btn-sm" data-delete="' + s.service_id + '">Delete</button></td>' +
        "</tr>"
    );
}

async function loadServices() {
    try {
        const response = await fetch("/api/services/all");
        if (!response.ok) return; // guard.js redirects if not allowed
        services = await response.json();
        rows.innerHTML = services.length === 0
            ? '<tr><td colspan="5" class="empty">No services yet.</td></tr>'
            : services.map(rowHtml).join("");
    } catch (err) {
        rows.innerHTML = '<tr><td colspan="5" class="empty">Could not load services.</td></tr>';
    }
}

function openForm(s) {
    editingId = s ? s.service_id : null;
    document.getElementById("msg").className = "form-message";
    document.getElementById("formTitle").textContent = s ? "Edit Service" : "Add Service";

    nameInput.value = s ? s.service_name : "";
    priceInput.value = s ? s.price : "";
    statusInput.value = s ? s.status : "Available";
    descInput.value = s ? (s.description || "") : "";

    panel.style.display = "block";
    panel.scrollIntoView({ behavior: "smooth" });
}

document.getElementById("addBtn").addEventListener("click", function () { openForm(null); });
document.getElementById("cancelBtn").addEventListener("click", function () { panel.style.display = "none"; });

document.getElementById("saveBtn").addEventListener("click", async function () {
    const button = this;
    button.disabled = true;

    const data = {
        service_name: nameInput.value,
        price: priceInput.value,
        status: statusInput.value,
        description: descInput.value
    };

    try {
        const result = editingId
            ? await sendJson("/api/services/" + editingId, "PUT", data)
            : await sendJson("/api/services", "POST", data);

        if (result.ok) {
            panel.style.display = "none";
            alert(result.body.message);
            loadServices();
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
        openForm(services.find(function (s) { return String(s.service_id) === edit.dataset.edit; }));
    }
    if (del) {
        if (!confirm("Delete this service? If it is on past bills it will be marked Unavailable instead.")) return;
        try {
            const result = await sendJson("/api/services/" + del.dataset.delete, "DELETE");
            alert(result.body.message || result.body.error);
        } catch (err) {
            alert("Could not reach the server.");
        }
        loadServices();
    }
});

loadServices();