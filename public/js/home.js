// load the room cards and the numbers on the home page from MySQL
async function loadHomeRooms() {
    const box = document.getElementById("homeRooms");

    try {
        const response = await fetch("/api/rooms/types");
        const types = await response.json();

        box.innerHTML = types.map(function (type) {
            const extra = getExtra(type.type_name);
            return (
                '<div class="card">' +
                    '<div class="card-img" style="background-image: url(\'' + extra.image + "'), " + extra.fallback + '"></div>' +
                    '<div class="card-body">' +
                        "<h3>" + escapeHtml(type.type_name) + "</h3>" +
                        '<p class="meta">Up to ' + type.capacity + " guests &middot; " + extra.chips.slice(1, 3).join(" &middot; ") + "</p>" +
                        '<p class="price">' + rupees(type.price_per_night) + " <span>/ night</span></p>" +
                        '<a href="room-details.html?id=' + type.room_type_id + '" class="card-link">View Details &rarr;</a>' +
                    "</div>" +
                "</div>"
            );
        }).join("");

        // numbers: rooms that can be booked (not in maintenance) and number of room types
        const rooms = types.reduce(function (sum, t) { return sum + Number(t.available_rooms); }, 0);
        document.getElementById("statRooms").textContent = rooms;
        document.getElementById("statTypes").textContent = types.length;
    } catch (err) {
        box.innerHTML = '<p class="center">Rooms could not be loaded right now.</p>';
    }
}

// load the service cards and the services number from MySQL
async function loadHomeServices() {
    const box = document.getElementById("homeServices");

    try {
        const response = await fetch("/api/services");
        const services = await response.json();

        const stat = document.getElementById("statServices");
        if (stat) stat.textContent = services.length;

        if (services.length === 0) {
            box.innerHTML = '<p class="center" style="grid-column: 1 / -1; color: #bbb">No services available right now.</p>';
            return;
        }

        // the home page shows the first 4, and the Services page shows all of them
        box.innerHTML = services.slice(0, 4).map(function (s, i) {
            return (
                '<div class="service-item">' +
                    '<span class="num">' + String(i + 1).padStart(2, "0") + "</span>" +
                    "<h3>" + escapeHtml(s.service_name) + "</h3>" +
                    "<p>" + escapeHtml(s.description || "") + "</p>" +
                    '<p class="service-price">' + rupees(s.price) + "</p>" +
                "</div>"
            );
        }).join("");
    } catch (err) {
        box.innerHTML = '<p class="center" style="grid-column: 1 / -1; color: #bbb">Services could not be loaded right now.</p>';
    }
}

// "Book Your Stay": go to room search when logged in, to register when not
async function fixBookStayButton() {
    const btn = document.getElementById("bookStayBtn");
    if (!btn) return;

    try {
        const response = await fetch("/api/auth/me");
        const data = await response.json();
        btn.href = data.loggedIn ? "rooms.html" : "register.html?next=rooms.html";
    } catch (err) {
        // server unreachable: leave the link as it is (register.html)
    }
}

loadHomeRooms();
loadHomeServices();
fixBookStayButton();