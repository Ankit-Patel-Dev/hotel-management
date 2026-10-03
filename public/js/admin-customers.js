const rows = document.getElementById("customerRows");
const panel = document.getElementById("panel");
const search = document.getElementById("search");

let editingId = null;
let myRole = "";

function rowHtml(c) {
    let actions = '<button class="btn btn-outline-dark btn-sm" data-edit="' + c.customer_id + '">Edit</button>';

    // only an admin deletes, and only a guest with no bookings
    if (myRole === "admin" && Number(c.bookings) === 0) {
        actions += '<button class="btn btn-danger btn-sm" data-delete="' + c.customer_id + '">Delete</button>';
    }

    const idProof = c.id_proof_type
        ? escapeHtml(c.id_proof_type) + "<br><small>" + escapeHtml(c.id_proof_masked || "") + "</small>"
        : "<small>Not added</small>";

    return (
        "<tr>" +
            "<td>" + c.customer_id + "</td>" +
            "<td>" + escapeHtml(c.name) + "<br><small>" + escapeHtml(c.email) + "</small></td>" +
            "<td>" + escapeHtml(c.phone || "-") + "</td>" +
            "<td>" + idProof + "</td>" +
            "<td>" + c.bookings + "</td>" +
            "<td>" + actions + "</td>" +
        "</tr>"
    );
}

async function loadCustomers() {
    try {
        const response = await fetch("/api/customers?q=" + encodeURIComponent(search.value.trim()));
        if (!response.ok) return; // guard.js redirects if not allowed
        const list = await response.json();

        rows.innerHTML = list.length === 0
            ? '<tr><td colspan="6" class="empty">No guests found.</td></tr>'
            : list.map(rowHtml).join("");
    } catch (err) {
        rows.innerHTML = '<tr><td colspan="6" class="empty">Could not load customers.</td></tr>';
    }
}

// the full profile (with the whole ID number) is loaded only for the edit form
async function openForm(id) {
    try {
        const response = await fetch("/api/customers/" + id);
        const c = await response.json();
        if (!response.ok) return alert(c.error);

        editingId = id;
        document.getElementById("msg").className = "form-message";
        document.getElementById("cName").value = c.name || "";
        document.getElementById("cEmail").value = c.email || "";
        document.getElementById("cPhone").value = c.phone || "";
        document.getElementById("cAddress").value = c.address || "";
        document.getElementById("cIdType").value = c.id_proof_type || "";
        document.getElementById("cIdNumber").value = c.id_proof_number || "";

        panel.style.display = "block";
        panel.scrollIntoView({ behavior: "smooth" });
    } catch (err) {
        alert("Could not load the customer.");
    }
}

async function init() {
    myRole = await currentRole();

    document.getElementById("cancelBtn").addEventListener("click", function () { panel.style.display = "none"; });
    document.getElementById("searchBtn").addEventListener("click", loadCustomers);
    document.getElementById("clearBtn").addEventListener("click", function () {
        search.value = "";
        loadCustomers();
    });
    search.addEventListener("keydown", function (e) {
        if (e.key === "Enter") loadCustomers();
    });

    document.getElementById("saveBtn").addEventListener("click", async function () {
        const button = this;
        button.disabled = true;

        try {
            const result = await sendJson("/api/customers/" + editingId, "PUT", {
                name: document.getElementById("cName").value,
                phone: document.getElementById("cPhone").value,
                address: document.getElementById("cAddress").value,
                id_proof_type: document.getElementById("cIdType").value,
                id_proof_number: document.getElementById("cIdNumber").value
            });

            if (result.ok) {
                panel.style.display = "none";
                alert(result.body.message);
                loadCustomers();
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

        if (edit) openForm(edit.dataset.edit);

        if (del) {
            if (!confirm("Delete this guest account?")) return;
            try {
                const result = await sendJson("/api/customers/" + del.dataset.delete, "DELETE");
                alert(result.body.message || result.body.error);
            } catch (err) {
                alert("Could not reach the server.");
            }
            loadCustomers();
        }
    });

    loadCustomers();
}

init();