const billRows = document.getElementById("billRows");       // staff page
const paymentRows = document.getElementById("paymentRows"); // staff page
const myBills = document.getElementById("myBills");         // customer page
const myPayments = document.getElementById("myPayments");   // customer page

let bills = [];
let role = "";

// ================= Staff page =================

function billRow(b) {
    const action = b.balance > 0
        ? '<button class="btn btn-gold btn-sm" data-pay="' + b.booking_id + '">Record Payment</button>'
        : '<span class="badge badge-paid">Settled</span>';

    return (
        "<tr>" +
            "<td>" + b.booking_id + "</td>" +
            "<td>" + escapeHtml(b.customer_name) + "</td>" +
            "<td>" + escapeHtml(b.type_name) + "<br><small>Room " + escapeHtml(b.room_number) + "</small></td>" +
            "<td>" + rupees(b.total) + "<br><small>Room " + rupees(b.room_charge) + " + Services " + rupees(b.services_total) + "</small></td>" +
            "<td>" + rupees(b.paid) + "</td>" +
            "<td><strong>" + rupees(b.balance) + "</strong></td>" +
            "<td>" + action + "</td>" +
        "</tr>"
    );
}

function paymentRow(p) {
    const canRefund = p.payment_status === "Paid" && (role === "admin" || role === "manager");
    const action = canRefund
        ? '<button class="btn btn-danger btn-sm" data-refund="' + p.payment_id + '">Refund</button>'
        : "-";

    return (
        "<tr>" +
            "<td>" + p.payment_id + "</td>" +
            "<td>#" + p.booking_id + "</td>" +
            "<td>" + escapeHtml(p.customer_name) + "</td>" +
            "<td>" + rupees(p.amount) + "</td>" +
            "<td>" + p.payment_method + "</td>" +
            "<td>" + p.payment_date + "</td>" +
            '<td><span class="badge badge-' + p.payment_status.toLowerCase() + '">' + p.payment_status + "</span></td>" +
            "<td>" + action + "</td>" +
        "</tr>"
    );
}

async function loadBills() {
    try {
        const response = await fetch("/api/payments/bills");
        if (!response.ok) return; // guard.js redirects if not allowed
        bills = await response.json();
        billRows.innerHTML = bills.length === 0
            ? '<tr><td colspan="7" class="empty">No confirmed bookings yet.</td></tr>'
            : bills.map(billRow).join("");
    } catch (err) {
        billRows.innerHTML = '<tr><td colspan="7" class="empty">Could not load bills.</td></tr>';
    }
}

async function loadPayments() {
    try {
        const response = await fetch("/api/payments");
        if (!response.ok) return;
        const list = await response.json();
        paymentRows.innerHTML = list.length === 0
            ? '<tr><td colspan="8" class="empty">No payments yet.</td></tr>'
            : list.map(paymentRow).join("");
    } catch (err) {
        paymentRows.innerHTML = '<tr><td colspan="8" class="empty">Could not load payments.</td></tr>';
    }
}

async function initStaff() {
    const payPanel = document.getElementById("payPanel");
    const payInfo = document.getElementById("payInfo");
    const payAmount = document.getElementById("payAmount");
    const payMethod = document.getElementById("payMethod");
    const paySave = document.getElementById("paySave");
    let payingId = null;

    // find out the role (refund button is only for admin and manager)
    try {
        const me = await (await fetch("/api/auth/me")).json();
        role = me.user ? me.user.role : "";
    } catch (err) {
        role = "";
    }

    // open the payment form
    billRows.addEventListener("click", function (e) {
        const btn = e.target.closest("button[data-pay]");
        if (!btn) return;

        const bill = bills.find(function (b) { return String(b.booking_id) === btn.dataset.pay; });
        payingId = bill.booking_id;
        payInfo.textContent = "Booking #" + bill.booking_id + " - " + bill.customer_name +
            " - Balance due " + rupees(bill.balance);
        payAmount.value = bill.balance;
        payAmount.max = bill.balance;
        payPanel.style.display = "block";
        payPanel.scrollIntoView({ behavior: "smooth" });
    });

    document.getElementById("payCancel").addEventListener("click", function () {
        payPanel.style.display = "none";
    });

    // save the payment
    paySave.addEventListener("click", async function () {
        paySave.disabled = true;
        try {
            const response = await fetch("/api/payments", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    booking_id: payingId,
                    amount: payAmount.value,
                    method: payMethod.value
                })
            });
            const data = await response.json();
            alert(data.message || data.error);

            if (response.ok) {
                payPanel.style.display = "none";
                loadBills();
                loadPayments();
            }
        } catch (err) {
            alert("Could not reach the server.");
        }
        paySave.disabled = false;
    });

    // refund
    paymentRows.addEventListener("click", async function (e) {
        const btn = e.target.closest("button[data-refund]");
        if (!btn) return;
        if (!confirm("Mark this payment as refunded?")) return;

        try {
            const response = await fetch("/api/payments/" + btn.dataset.refund + "/refund", { method: "PUT" });
            const data = await response.json();
            alert(data.message || data.error);
        } catch (err) {
            alert("Could not reach the server.");
        }
        loadBills();
        loadPayments();
    });

    loadBills();
    loadPayments();
}

// ================= Customer page =================

async function initCustomer() {
    try {
        const results = await Promise.all([
            fetch("/api/payments/my-bills"),
            fetch("/api/payments/my")
        ]);
        if (!results[0].ok || !results[1].ok) return; // guard.js redirects if not logged in

        const billList = await results[0].json();
        const payList = await results[1].json();

        myBills.innerHTML = billList.length === 0
            ? '<p class="no-rooms" style="display:block">No bills yet. A bill appears once the hotel confirms your booking.</p>'
            : billList.map(function (b) {
                const settled = b.balance <= 0;
                return (
                    '<div class="booking-card">' +
                        "<div>" +
                            '<p class="room-tag">Booking #' + b.booking_id + "</p>" +
                            "<h3>" + escapeHtml(b.type_name) + " &middot; Room " + escapeHtml(b.room_number) + "</h3>" +
                            "<p>" + b.check_in + " &rarr; " + b.check_out + "</p>" +
                            '<p class="bill-lines">Room ' + rupees(b.room_charge) + " &middot; Services " + rupees(b.services_total) +
                            " &middot; Total " + rupees(b.total) + " &middot; Paid " + rupees(b.paid) + "</p>" +
                        "</div>" +
                        '<div class="booking-side">' +
                            '<span class="badge ' + (settled ? "badge-paid" : "badge-pending") + '">' + (settled ? "Settled" : "Balance due") + "</span>" +
                            '<p class="price">' + rupees(b.balance) + "</p>" +
                        "</div>" +
                    "</div>"
                );
            }).join("");

        myPayments.innerHTML = payList.length === 0
            ? '<p class="no-rooms" style="display:block">No payments yet.</p>'
            : payList.map(function (p) {
                return (
                    '<div class="booking-card">' +
                        "<div>" +
                            '<p class="room-tag">Payment #' + p.payment_id + " &middot; Booking #" + p.booking_id + "</p>" +
                            "<h3>" + p.payment_method + "</h3>" +
                            "<p>" + p.payment_date + "</p>" +
                        "</div>" +
                        '<div class="booking-side">' +
                            '<span class="badge badge-' + p.payment_status.toLowerCase() + '">' + p.payment_status + "</span>" +
                            '<p class="price">' + rupees(p.amount) + "</p>" +
                        "</div>" +
                    "</div>"
                );
            }).join("");
    } catch (err) {
        myBills.innerHTML = '<p class="no-rooms" style="display:block">Could not load your payments.</p>';
    }
}

if (billRows) initStaff();
if (myBills) initCustomer();