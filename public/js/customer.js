// ================= Dashboard page =================
const nextStay = document.getElementById("nextStay");

async function initDashboard() {
    try {
        const results = await Promise.all([
            fetch("/api/customers/summary"),
            fetch("/api/customers/me")
        ]);
        if (!results[0].ok || !results[1].ok) return; // guard.js redirects if not logged in

        const summary = await results[0].json();
        const profile = await results[1].json();

        document.getElementById("stActive").textContent = summary.active_bookings;
        document.getElementById("stTotal").textContent = summary.total_bookings;
        document.getElementById("stBalance").textContent = rupees(summary.balance_due);

        // remind guests who have not added an ID proof
        if (!profile.id_proof_type || !profile.id_proof_number) {
            document.getElementById("profileAlert").style.display = "block";
        }

        const s = summary.next_stay;
        nextStay.innerHTML = !s
            ? '<p class="no-rooms" style="display:block">No upcoming stay. <a href="/rooms.html" style="color:var(--gold-dark);font-weight:600">Book a room</a></p>'
            : '<div class="booking-card">' +
                  "<div>" +
                      '<p class="room-tag">Booking #' + s.booking_id + "</p>" +
                      "<h3>" + escapeHtml(s.type_name) + " &middot; Room " + escapeHtml(s.room_number) + "</h3>" +
                      "<p>" + s.check_in + " &rarr; " + s.check_out + " (" + s.nights + (s.nights === 1 ? " night" : " nights") + ")</p>" +
                  "</div>" +
                  '<div class="booking-side"><span class="badge badge-' + s.booking_status.toLowerCase() + '">' + s.booking_status + "</span></div>" +
              "</div>";
    } catch (err) {
        nextStay.innerHTML = '<p class="no-rooms" style="display:block">Could not load your dashboard.</p>';
    }
}

// ================= Profile page =================
function showBox(id, text, type) {
    const box = document.getElementById(id);
    box.className = "form-message " + type;
    box.textContent = text;
}

async function sendJson(url, method, data) {
    const response = await fetch(url, {
        method: method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
    });
    const body = await response.json().catch(function () { return {}; });
    return { ok: response.ok, body: body };
}

async function initProfile() {
    const form = document.getElementById("profileForm");

    // fill the form from the database
    try {
        const response = await fetch("/api/customers/me");
        if (!response.ok) return; // guard.js redirects if not logged in
        const p = await response.json();

        document.getElementById("name").value = p.name || "";
        document.getElementById("email").value = p.email || "";
        document.getElementById("phone").value = p.phone || "";
        document.getElementById("address").value = p.address || "";
        document.getElementById("idType").value = p.id_proof_type || "";
        document.getElementById("idNumber").value = p.id_proof_number || "";
    } catch (err) {
        showBox("profileMessage", "Could not load your profile.", "error-box");
    }

    // save profile
    form.addEventListener("submit", async function (e) {
        e.preventDefault();
        const button = form.querySelector("button[type=submit]");
        button.disabled = true;

        try {
            const result = await sendJson("/api/customers/me", "PUT", {
                name: document.getElementById("name").value,
                phone: document.getElementById("phone").value,
                address: document.getElementById("address").value,
                id_proof_type: document.getElementById("idType").value,
                id_proof_number: document.getElementById("idNumber").value
            });
            showBox("profileMessage", result.body.message || result.body.error, result.ok ? "success-box" : "error-box");
        } catch (err) {
            showBox("profileMessage", "Could not reach the server.", "error-box");
        }
        button.disabled = false;
    });

    // change password
    const passwordForm = document.getElementById("passwordForm");

    passwordForm.addEventListener("submit", async function (e) {
        e.preventDefault();

        const current = document.getElementById("currentPassword").value;
        const next = document.getElementById("newPassword").value;
        const confirm = document.getElementById("confirmNewPassword").value;

        if (next.length < 6) return showBox("passwordMessage", "New password must be at least 6 characters.", "error-box");
        if (next !== confirm) return showBox("passwordMessage", "New passwords do not match.", "error-box");

        const button = passwordForm.querySelector("button[type=submit]");
        button.disabled = true;

        try {
            const result = await sendJson("/api/customers/password", "PUT", {
                current_password: current,
                new_password: next
            });
            showBox("passwordMessage", result.body.message || result.body.error, result.ok ? "success-box" : "error-box");
            if (result.ok) passwordForm.reset();
        } catch (err) {
            showBox("passwordMessage", "Could not reach the server.", "error-box");
        }
        button.disabled = false;
    });
}

if (nextStay) initDashboard();
if (document.getElementById("profileForm")) initProfile();

// show / hide password buttons
document.querySelectorAll(".pass-toggle").forEach(function (btn) {
    btn.addEventListener("click", function () {
        const input = document.getElementById(btn.dataset.target);
        if (input.type === "password") {
            input.type = "text";
            btn.textContent = "Hide";
        } else {
            input.type = "password";
            btn.textContent = "Show";
        }
    });
});