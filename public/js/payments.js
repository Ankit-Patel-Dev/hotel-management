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

        if (!results[0].ok || !results[1].ok) return;

        const billList = await results[0].json();
        const payList = await results[1].json();

        myBills.innerHTML = billList.length === 0
            ? '<p class="no-rooms" style="display:block">No bills yet. A bill appears once the hotel confirms your booking.</p>'
            : billList.map(function (b) {
                const settled = b.balance <= 0;

                const payButton = !settled
                    ? '<button class="btn btn-gold btn-sm" data-online-pay="' +
                      Number(b.booking_id) + '">Pay Online</button>'
                    : '<span class="badge badge-paid">Settled</span>';

                return (
                    '<div class="booking-card">' +
                        '<div>' +
                            '<p class="room-tag">Booking #' + Number(b.booking_id) + '</p>' +
                            '<h3>' + escapeHtml(b.type_name) +
                            ' &middot; Room ' + escapeHtml(b.room_number) + '</h3>' +
                            '<p>' + escapeHtml(b.check_in) + ' &rarr; ' +
                            escapeHtml(b.check_out) + '</p>' +
                            '<p class="bill-lines">Room ' + rupees(b.room_charge) +
                            ' &middot; Services ' + rupees(b.services_total) +
                            ' &middot; Total ' + rupees(b.total) +
                            ' &middot; Paid ' + rupees(b.paid) + '</p>' +
                        '</div>' +
                        '<div class="booking-side">' +
                            '<span class="badge ' +
                            (settled ? 'badge-paid' : 'badge-pending') + '">' +
                            (settled ? 'Settled' : 'Balance due') + '</span>' +
                            '<p class="price">' + rupees(b.balance) + '</p>' +
                            payButton +
                        '</div>' +
                    '</div>'
                );
            }).join('');

        myPayments.innerHTML = payList.length === 0
            ? '<p class="no-rooms" style="display:block">No payments yet.</p>'
            : payList.map(function (p) {
                return (
                    '<div class="booking-card">' +
                        '<div>' +
                            '<p class="room-tag">Payment #' + Number(p.payment_id) +
                            ' &middot; Booking #' + Number(p.booking_id) + '</p>' +
                            '<h3>' + escapeHtml(p.payment_method) + '</h3>' +
                            '<p>' + escapeHtml(p.payment_date) + '</p>' +
                        '</div>' +
                        '<div class="booking-side">' +
                            '<span class="badge badge-' +
                            escapeHtml(p.payment_status.toLowerCase()) + '">' +
                            escapeHtml(p.payment_status) + '</span>' +
                            '<p class="price">' + rupees(p.amount) + '</p>' +
                        '</div>' +
                    '</div>'
                );
            }).join('');

    } catch (err) {
        console.error(err);
        myBills.innerHTML =
            '<p class="no-rooms" style="display:block">Could not load your payments.</p>';
    }
}

// Handle clicks on dynamically rendered Pay Online buttons.
if (myBills) {
    myBills.addEventListener('click', async function (event) {
        const button = event.target.closest('button[data-online-pay]');
        if (!button) return;

        if (typeof Razorpay === 'undefined') {
            alert('Razorpay Checkout did not load. Refresh the page and try again.');
            return;
        }

        const bookingId = Number(button.dataset.onlinePay);

        if (!Number.isSafeInteger(bookingId) || bookingId <= 0) {
            alert('Invalid booking.');
            return;
        }

        button.disabled = true;
        const originalText = button.textContent;
        button.textContent = 'Preparing payment...';

        try {
            // The server calculates the actual outstanding amount.
            const orderResponse = await fetch('/api/payments/razorpay/order', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ booking_id: bookingId })
            });

            const order = await orderResponse.json();

            if (!orderResponse.ok) {
                throw new Error(order.error || 'Could not create payment order.');
            }

            const checkout = new Razorpay({
                key: order.key_id,
                amount: order.amount,
                currency: order.currency,
                name: 'Innova Hotel',
                description: 'Payment for booking #' + bookingId,
                order_id: order.order_id,

                handler: async function (response) {
                    try {
                        const verifyResponse = await fetch(
                            '/api/payments/razorpay/verify',
                            {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    booking_id: bookingId,
                                    razorpay_order_id: response.razorpay_order_id,
                                    razorpay_payment_id: response.razorpay_payment_id,
                                    razorpay_signature: response.razorpay_signature
                                })
                            }
                        );

                        const result = await verifyResponse.json();

                        if (!verifyResponse.ok) {
                            throw new Error(
                                result.error || 'Payment verification failed.'
                            );
                        }

                        alert('Payment verified successfully.');

// Reload bills and payment history.
await initCustomer();

// Restore the button state.
button.disabled = false;
button.textContent = originalText;

                    } catch (err) {
                        console.error(err);
                        alert(
                            'Payment verification could not be completed. ' +
                            'Check your payment history before attempting another payment.'
                        );
                    } finally {
                        button.disabled = false;
                        button.textContent = originalText;
                    }
                },

                modal: {
                    ondismiss: function () {
                        button.disabled = false;
                        button.textContent = originalText;
                    }
                },

                theme: {
                    color: '#b9975b'
                }
            });

            checkout.on('payment.failed', function (response) {
                console.error('Razorpay payment failed:', response.error);
                alert(
                    'Payment failed or was not completed. ' +
                    'Check your payment history before trying again.'
                );
                button.disabled = false;
                button.textContent = originalText;
            });

            checkout.open();

        } catch (err) {
            console.error(err);
            alert(err.message || 'Could not start the online payment.');
            button.disabled = false;
            button.textContent = originalText;
        }
    });
}
// Initialize the payment section on the correct dashboard.
if (myBills && myPayments) {
    initCustomer();
}

if (billRows && paymentRows) {
    initStaff();
}