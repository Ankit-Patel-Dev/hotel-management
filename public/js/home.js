// load the room cards on the home page from MySQL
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
    } catch (err) {
        box.innerHTML = '<p class="center">Rooms could not be loaded right now.</p>';
    }
}

loadHomeRooms();