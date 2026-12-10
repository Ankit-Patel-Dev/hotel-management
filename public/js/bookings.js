const bookingList = document.getElementById("bookingList");

async function loadBookings() {
    try {
        const response = await fetch("/api/bookings/my");
        if (!response.ok) return; // guard.js redirects if not logged in

        const bookings = await response.json();

        if (bookings.length === 0) {
            bookingList.innerHTML = '<p class="no-rooms" style="display:block">You have no bookings yet.</p>';
            return;
        }

        bookingList.innerHTML = bookings.map(function (b) {
            const canCancel = b.booking_status === "Pending" || b.booking_status === "Confirmed";
            return (
                '<div class="booking-card">' +
                    '<div>' +
                        '<p class="room-tag">Booking #' + b.booking_id + "</p>" +
                        "<h3>" + escapeHtml(b.type_name) + " &middot; Room " + escapeHtml(b.room_number) + "</h3>" +
                        "<p>" + b.check_in + " &rarr; " + b.check_out + " (" + b.nights + (b.nights === 1 ? " night" : " nights") + ")</p>" +
                    "</div>" +
                    '<div class="booking-side">' +
                        '<span class="badge badge-' + b.booking_status.toLowerCase() + '">' + b.booking_status + "</span>" +
                        '<p class="price">' + rupees(b.total) + "</p>" +
                        (canCancel ? '<button class="btn btn-outline-dark cancel-btn" data-id="' + b.booking_id + '">Cancel</button>' : "") +
                        (b.booking_status === "Completed" && !b.reviewed
                            ? '<button class="btn btn-gold review-btn" data-id="' + b.booking_id + '">Write a review</button>'
                            : "") +
                        (b.reviewed ? '<p class="room-tag">Reviewed</p>' : "") +
                    "</div>" +
                "</div>"
            );
        }).join("");

        document.querySelectorAll(".cancel-btn").forEach(function (btn) {
            btn.addEventListener("click", async function () {
                if (!confirm("Cancel this booking?")) return;

                const res = await fetch("/api/bookings/" + btn.dataset.id + "/cancel", { method: "PUT" });
                const data = await res.json();
                alert(data.message || data.error);
                loadBookings();
            });
        });

        // "Write a review" opens the pop-up card (see review-modal.js)
        document.querySelectorAll(".review-btn").forEach(function (btn) {
            btn.addEventListener("click", function () {
                const roomText = btn.closest(".booking-card").querySelector("h3").textContent;
                openReviewModal(btn.dataset.id, roomText, loadBookings);
            });
        });
    } catch (err) {
        bookingList.innerHTML = '<p class="no-rooms" style="display:block">Could not load bookings.</p>';
    }
}

loadBookings();