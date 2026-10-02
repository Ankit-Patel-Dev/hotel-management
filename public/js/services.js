const serviceGrid = document.getElementById("serviceGrid");     // public page
const requestBtn = document.getElementById("requestBtn");       // customer page
const addBtn = document.getElementById("addBtn");               // staff page

const bookingSelect = document.getElementById("bookingSelect");
const serviceSelect = document.getElementById("serviceSelect");
const quantityInput = document.getElementById("quantity");

// today as 2026-10-02 (local time)
function todayString() {
    const d = new Date();
    return d.getFullYear() + "-" +
        String(d.getMonth() + 1).padStart(2, "0") + "-" +
        String(d.getDate()).padStart(2, "0");
}

function fillServices(list) {
    serviceSelect.innerHTML = list.map(function (s) {
        return '<option value="' + s.service_id + '">' +
            escapeHtml(s.service_name) + " - " + rupees(s.price) + "</option>";
    }).join("");
}

// ================= Public page =================
async function initPublic() {
    try {
        const response = await fetch("/api/services");
        const list = await response.json();

        serviceGrid.innerHTML = list.length === 0
            ? '<p class="no-rooms" style="display:block">No services available right now.</p>'
            : list.map(function (s, i) {
                return (
                    '<div class="service-card">' +
                        '<span class="num">0' + (i + 1) + "</span>" +
                        "<h3>" + escapeHtml(s.service_name) + "</h3>" +
                        "<p>" + escapeHtml(s.description || "") + "</p>" +
                        '<p class="price">' + rupees(s.price) + "</p>" +
                    "</div>"
                );
            }).join("");
    } catch (err) {
        serviceGrid.innerHTML = '<p class="no-rooms" style="display:block">Could not load services.</p>';
    }
}

// ================= Customer page =================
async function loadMyServices() {
    const box = document.getElementById("myServices");
    try {
        const response = await fetch("/api/services/usage/my");
        if (!response.ok) return;
        const list = await response.json();

        box.innerHTML = list.length === 0
            ? '<p class="no-rooms" style="display:block">You have not requested any service yet.</p>'
            : list.map(function (u) {
                return (
                    '<div class="booking-card">' +
                        "<div>" +
                            '<p class="room-tag">Booking #' + u.booking_id + "</p>" +
                            "<h3>" + escapeHtml(u.service_name) + " x " + u.quantity + "</h3>" +
                            "<p>" + u.usage_date + "</p>" +
                        "</div>" +
                        '<div class="booking-side"><p class="price">' + rupees(u.cost) + "</p></div>" +
                    "</div>"
                );
            }).join("");
    } catch (err) {
        box.innerHTML = '<p class="no-rooms" style="display:block">Could not load your services.</p>';
    }
}

async function initCustomer() {
    try {
        const results = await Promise.all([fetch("/api/bookings/my"), fetch("/api/services")]);
        if (!results[0].ok) return; // guard.js redirects if not logged in

        const bookings = await results[0].json();
        const services = await results[1].json();
        const today = todayString();

        // only confirmed bookings that have not ended
        const usable = bookings.filter(function (b) {
            return b.booking_status === "Confirmed" && b.check_out >= today;
        });

        bookingSelect.innerHTML = usable.length === 0
            ? '<option value="">No confirmed booking</option>'
            : usable.map(function (b) {
                return '<option value="' + b.booking_id + '">#' + b.booking_id + " - " +
                    escapeHtml(b.type_name) + " (" + b.check_in + " to " + b.check_out + ")</option>";
            }).join("");

        fillServices(services);
        loadMyServices();
    } catch (err) {
        showMessage("Could not load the page.", "error-box");
    }

    requestBtn.addEventListener("click", function () {
        sendRequest("/api/services/request", requestBtn, loadMyServices);
    });
}

function showMessage(text, type) {
    const box = document.getElementById("formMessage");
    if (!box) return alert(text);
    box.className = "form-message " + type;
    box.textContent = text;
}

// sends the chosen booking, service and quantity
async function sendRequest(url, button, refresh) {
    if (!bookingSelect.value) {
        showMessage("You need a confirmed booking first.", "error-box");
        return;
    }

    button.disabled = true;
    try {
        const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                booking_id: bookingSelect.value,
                service_id: serviceSelect.value,
                quantity: quantityInput.value
            })
        });
        const data = await response.json();
        showMessage(data.message || data.error, response.ok ? "success-box" : "error-box");
        if (response.ok) {
            quantityInput.value = 1;
            refresh();
        }
    } catch (err) {
        showMessage("Could not reach the server.", "error-box");
    }
    button.disabled = false;
}

// ================= Staff page =================
async function loadUsage() {
    const rows = document.getElementById("usageRows");
    try {
        const response = await fetch("/api/services/usage");
        if (!response.ok) return;
        const list = await response.json();

        rows.innerHTML = list.length === 0
            ? '<tr><td colspan="7" class="empty">No services used yet.</td></tr>'
            : list.map(function (u) {
                return (
                    "<tr>" +
                        "<td>" + u.usage_id + "</td>" +
                        "<td>#" + u.booking_id + "</td>" +
                        "<td>" + escapeHtml(u.customer_name) + "</td>" +
                        "<td>" + escapeHtml(u.service_name) + "</td>" +
                        "<td>" + u.quantity + "</td>" +
                        "<td>" + rupees(u.cost) + "</td>" +
                        "<td>" + u.usage_date + "</td>" +
                    "</tr>"
                );
            }).join("");
    } catch (err) {
        rows.innerHTML = '<tr><td colspan="7" class="empty">Could not load service usage.</td></tr>';
    }
}

async function initStaff() {
    try {
        const results = await Promise.all([fetch("/api/payments/bills"), fetch("/api/services")]);
        if (!results[0].ok) return; // guard.js redirects if not allowed

        const bills = await results[0].json();
        const services = await results[1].json();
        const today = todayString();

        const usable = bills.filter(function (b) {
            return b.booking_status === "Confirmed" && b.check_out >= today;
        });

        bookingSelect.innerHTML = usable.length === 0
            ? '<option value="">No active confirmed booking</option>'
            : usable.map(function (b) {
                return '<option value="' + b.booking_id + '">#' + b.booking_id + " - " +
                    escapeHtml(b.customer_name) + " (Room " + escapeHtml(b.room_number) + ")</option>";
            }).join("");

        fillServices(services);
        loadUsage();
    } catch (err) {
        alert("Could not load the page.");
    }

    addBtn.addEventListener("click", function () {
        sendRequest("/api/services/add", addBtn, loadUsage);
    });
}

if (serviceGrid) initPublic();
if (requestBtn) initCustomer();
if (addBtn) initStaff();