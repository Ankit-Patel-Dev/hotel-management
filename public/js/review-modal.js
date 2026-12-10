// Pop-up card for writing a review (opened from My Bookings).
// openReviewModal(bookingId, roomText, onDone): onDone runs after a review is saved.
function openReviewModal(bookingId, roomText, onDone) {
    let rating = 0;
    const labels = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

    // build the card and put it in the middle of the screen
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.innerHTML =
        '<div class="modal-card" role="dialog" aria-modal="true" aria-label="Write a review">' +
            '<button type="button" class="modal-close" aria-label="Close">&times;</button>' +
            '<div class="modal-body">' +
                '<p class="room-tag">Booking #' + bookingId + "</p>" +
                "<h3>Rate your stay</h3>" +
                '<p class="modal-sub">' + escapeHtml(roomText) + "</p>" +
                '<div class="star-row">' +
                    [1, 2, 3, 4, 5].map(function (n) {
                        return '<button type="button" class="star" data-v="' + n + '" aria-label="' + n + ' star">&#9733;</button>';
                    }).join("") +
                "</div>" +
                '<p class="star-label">Tap a star</p>' +
                '<textarea id="reviewText" maxlength="500" rows="4" placeholder="Tell us about your stay (optional)"></textarea>' +
                '<p class="char-count"><span id="charCount">0</span>/500</p>' +
                '<p class="modal-error" id="reviewError"></p>' +
                '<div class="modal-actions">' +
                    '<button type="button" class="btn btn-outline-dark" id="reviewCancel">Cancel</button>' +
                    '<button type="button" class="btn btn-gold" id="reviewSubmit">Submit review</button>' +
                "</div>" +
            "</div>" +
        "</div>";
    document.body.appendChild(overlay);
    document.body.style.overflow = "hidden";           // stop the page behind from scrolling

    const stars = overlay.querySelectorAll(".star");
    const starLabel = overlay.querySelector(".star-label");
    const textBox = overlay.querySelector("#reviewText");
    const errorBox = overlay.querySelector("#reviewError");
    const submitBtn = overlay.querySelector("#reviewSubmit");

    // colour the first n stars gold
    function paint(n) {
        stars.forEach(function (s, i) { s.classList.toggle("on", i < n); });
        starLabel.textContent = n ? labels[n] : "Tap a star";
    }

    function closeModal() {
        document.removeEventListener("keydown", onKey);
        overlay.remove();
        document.body.style.overflow = "";
    }
    function onKey(e) { if (e.key === "Escape") closeModal(); }
    document.addEventListener("keydown", onKey);

    stars.forEach(function (s) {
        s.addEventListener("mouseover", function () { paint(Number(s.dataset.v)); });   // preview
        s.addEventListener("click", function () { rating = Number(s.dataset.v); paint(rating); errorBox.textContent = ""; });
    });
    overlay.querySelector(".star-row").addEventListener("mouseleave", function () { paint(rating); });

    textBox.addEventListener("input", function () {
        overlay.querySelector("#charCount").textContent = textBox.value.length;
    });

    overlay.querySelector(".modal-close").addEventListener("click", closeModal);
    overlay.querySelector("#reviewCancel").addEventListener("click", closeModal);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) closeModal(); });   // click outside

    submitBtn.addEventListener("click", async function () {
        if (rating === 0) {
            errorBox.textContent = "Please choose a star rating.";
            return;
        }
        submitBtn.disabled = true;
        submitBtn.textContent = "Saving...";
        try {
            const res = await fetch("/api/reviews", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ booking_id: bookingId, rating: rating, comment: textBox.value }),
            });
            const data = await res.json();
            if (!res.ok) {
                errorBox.textContent = data.error || "Could not save your review.";
                submitBtn.disabled = false;
                submitBtn.textContent = "Submit review";
                return;
            }
            // success: thank-you message inside the same card, then close
            overlay.querySelector(".modal-body").innerHTML =
                '<div class="modal-thanks"><div class="tick">&#10003;</div><h3>Thank you!</h3>' +
                "<p>Your review has been saved.</p></div>";
            setTimeout(function () { closeModal(); if (onDone) onDone(); }, 1500);
        } catch (err) {
            errorBox.textContent = "Network problem. Please try again.";
            submitBtn.disabled = false;
            submitBtn.textContent = "Submit review";
        }
    });
}
