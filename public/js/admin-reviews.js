// Admin and manager: manage guest reviews (hide, show, delete)
const rows = document.getElementById("reviewRows");
const ratingFilter = document.getElementById("ratingFilter");
const statusFilter = document.getElementById("statusFilter");

let reviews = [];
let role = "";

// 5 stars as text, for example 4 gives ★★★★☆
function starsText(n) {
    return "★".repeat(n) + "☆".repeat(5 - n);
}

function rowHtml(r) {
    const hidden = r.status === "Hidden";
    return (
        "<tr>" +
            "<td>" + r.review_id + "</td>" +
            "<td><strong>" + escapeHtml(r.customer_name) + "</strong><br><small>Booking #" + r.booking_id + "</small></td>" +
            "<td>" + escapeHtml(r.type_name) + "<br><small>Room " + escapeHtml(r.room_number) + "</small></td>" +
            '<td style="color:#c9a24d;letter-spacing:2px;white-space:nowrap">' + starsText(r.rating) + "</td>" +
            "<td>" + escapeHtml(r.comment || "-") + "</td>" +
            "<td>" + r.review_date + "</td>" +
            '<td><span class="badge ' + (hidden ? "badge-unavailable" : "badge-available") + '">' + r.status + "</span></td>" +
            "<td>" +
                '<button class="btn btn-outline-dark btn-sm" data-toggle="' + r.review_id + '" data-to="' + (hidden ? "Visible" : "Hidden") + '">' +
                    (hidden ? "Show" : "Hide") + "</button>" +
                (role === "admin" ? '<button class="btn btn-danger btn-sm" data-delete="' + r.review_id + '">Delete</button>' : "") +
            "</td>" +
        "</tr>"
    );
}

// show the rows that match the two filters
function showRows() {
    const shown = reviews.filter(function (r) {
        const ratingOk = ratingFilter.value === "all" || String(r.rating) === ratingFilter.value;
        const statusOk = statusFilter.value === "all" || r.status === statusFilter.value;
        return ratingOk && statusOk;
    });
    rows.innerHTML = shown.length === 0
        ? '<tr><td colspan="8" class="empty">No reviews found.</td></tr>'
        : shown.map(rowHtml).join("");
}

async function loadReviews() {
    try {
        const response = await fetch("/api/reviews/all");
        if (!response.ok) return; // guard.js redirects if not allowed
        const data = await response.json();
        reviews = data.reviews;
        document.getElementById("stTotal").textContent = data.total;
        document.getElementById("stAverage").textContent = data.average === null ? "-" : data.average;
        document.getElementById("stHidden").textContent = data.hidden;
        showRows();
    } catch (err) {
        rows.innerHTML = '<tr><td colspan="8" class="empty">Could not load reviews.</td></tr>';
    }
}

ratingFilter.addEventListener("change", showRows);
statusFilter.addEventListener("change", showRows);

rows.addEventListener("click", async function (e) {
    const toggle = e.target.closest("button[data-toggle]");
    const del = e.target.closest("button[data-delete]");

    if (toggle) {
        const result = await sendJson("/api/reviews/" + toggle.dataset.toggle + "/status", "PUT", { status: toggle.dataset.to });
        if (!result.ok) alert(result.body.error || "Could not update the review.");
        loadReviews();
    }
    if (del) {
        if (!confirm("Delete this review for good? Hiding it is safer.")) return;
        const result = await sendJson("/api/reviews/" + del.dataset.delete, "DELETE");
        if (!result.ok) alert(result.body.error || "Could not delete the review.");
        loadReviews();
    }
});

// find the role first, so only the admin sees the Delete button
currentRole().then(function (r) {
    role = r;
    loadReviews();
});
