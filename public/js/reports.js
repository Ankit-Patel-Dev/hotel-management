// horizontal bars drawn with plain HTML and CSS
function bars(list, labelKey, valueKey) {
    if (list.length === 0) return '<p class="empty">No data yet.</p>';

    const max = Math.max.apply(null, list.map(function (x) { return x[valueKey]; }).concat([1]));

    return list.map(function (item) {
        const width = Math.round((item[valueKey] / max) * 100);
        return (
            '<div class="bar-row">' +
                '<span class="bar-label">' + escapeHtml(item[labelKey]) + "</span>" +
                '<div class="bar-track"><div class="bar-fill" style="width:' + width + '%"></div></div>' +
                '<span class="bar-value">' + rupees(item[valueKey]) + "</span>" +
            "</div>"
        );
    }).join("");
}

function badges(list, key) {
    if (list.length === 0) return '<span class="empty">None</span>';
    return list.map(function (x) {
        return '<span class="badge badge-' + String(x[key]).toLowerCase() + '">' +
            escapeHtml(x[key]) + ": " + x.total + "</span>";
    }).join("");
}

function rowsOrEmpty(list, columns, builder) {
    return list.length === 0
        ? '<tr><td colspan="' + columns + '" class="empty">No data yet.</td></tr>'
        : list.map(builder).join("");
}

function show(id, html) {
    document.getElementById(id).innerHTML = html;
}

async function loadReports() {
    const errorBox = document.getElementById("reportError");

    try {
        const response = await fetch("/api/reports");
        if (!response.ok) {
            // 401 or 403 means the guard is redirecting, so only show real failures
            if (response.status === 500) {
                errorBox.textContent = "Could not load the reports. Check the server terminal for the SQL error.";
                errorBox.hidden = false;
            }
            return;
        }
        const r = await response.json();

        // cards
        document.getElementById("kRevenue").textContent = rupees(r.summary.revenue);
        document.getElementById("kMonth").textContent = rupees(r.summary.month_revenue);
        document.getElementById("kOutstanding").textContent = rupees(r.summary.outstanding);
        document.getElementById("kBookings").textContent = r.summary.total_bookings;
        document.getElementById("kOccupancy").textContent = r.summary.occupancy_30d + "%";
        document.getElementById("occupancyBig").textContent = r.summary.occupancy_30d + "%";

        // bars
        show("monthlyBars", bars(r.monthly, "label", "revenue"));
        show("methodBars", bars(r.methods, "payment_method", "revenue"));
        show("serviceBars", bars(r.services, "service_name", "revenue"));

        // status badges
        show("roomStatus", badges(r.room_status, "status"));
        show("bookingStatus", badges(r.booking_status, "booking_status"));

        // tables
        show("typeRows", rowsOrEmpty(r.room_types, 4, function (t) {
            return "<tr><td>" + escapeHtml(t.type_name) + "</td><td>" + t.bookings + "</td><td>" +
                t.nights + "</td><td>" + rupees(t.booked_value) + "</td></tr>";
        }));

        show("customerRows", rowsOrEmpty(r.top_customers, 3, function (c) {
            return "<tr><td>" + escapeHtml(c.name) + "</td><td>" + c.bookings + "</td><td>" +
                rupees(c.paid) + "</td></tr>";
        }));

        show("balanceRows", rowsOrEmpty(r.outstanding, 5, function (b) {
            return "<tr><td>#" + b.booking_id + "</td><td>" + escapeHtml(b.customer_name) + "</td><td>" +
                rupees(b.total) + "</td><td>" + rupees(b.paid) + "</td><td><strong>" +
                rupees(b.balance) + "</strong></td></tr>";
        }));

        document.getElementById("outstandingNote").textContent =
            r.summary.outstanding_count + " booking(s) with a balance due" +
            (r.summary.outstanding_count > 10 ? " (showing the 10 largest)" : "") + ".";

        errorBox.hidden = true;
    } catch (err) {
        errorBox.textContent = "Could not reach the server.";
        errorBox.hidden = false;
    }
}

document.getElementById("printBtn").addEventListener("click", function () {
    window.print();
});

loadReports();