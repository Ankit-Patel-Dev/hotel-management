// read dates and guests sent from the home page or the search strip
const params = new URLSearchParams(window.location.search);

const checkinInput = document.getElementById("checkin");
const checkoutInput = document.getElementById("checkout");
const guestsInput = document.getElementById("guests");

if (params.get("checkin")) checkinInput.value = params.get("checkin");
if (params.get("checkout")) checkoutInput.value = params.get("checkout");
if (params.get("guests")) guestsInput.value = params.get("guests");

// the dates may have come from the search bar, so refresh the placeholders
if (window.refreshDatePlaceholders) refreshDatePlaceholders();

const checkinDate = checkinInput.value;
const checkoutDate = checkoutInput.value;
const guests = parseInt(guestsInput.value) || 1;
const hasDates = checkinDate !== "" && checkoutDate !== "";

const roomList = document.getElementById("roomList");
const filterBar = document.getElementById("filterBar");
const noRooms = document.getElementById("noRooms");

let allTypes = [];
let selectedId = "all";

// extra part of the link so dates reach the details page
function linkQuery() {
    let query = "";
    if (hasDates) query += "&checkin=" + checkinDate + "&checkout=" + checkoutDate;
    query += "&guests=" + guests;
    return query;
}

// get room types from the API
async function loadRooms() {
    let url = "/api/rooms/types";
    if (hasDates) url += "?checkin=" + checkinDate + "&checkout=" + checkoutDate;

    try {
        const response = await fetch(url);
        const data = await response.json();

        if (!response.ok) {
            roomList.innerHTML = '<p class="no-rooms" style="display:block">' +
                escapeHtml(data.error) + "</p>";
            return;
        }

        allTypes = data;
        buildFilters();
        showRooms();
    } catch (err) {
        roomList.innerHTML =
            '<p class="no-rooms" style="display:block">Could not load rooms. Please try again.</p>';
    }
}

// one filter button per room type, made from the data
function buildFilters() {
    filterBar.innerHTML = '<button class="filter-btn active" data-id="all">All</button>';

    allTypes.forEach(function (type) {
        filterBar.innerHTML +=
            '<button class="filter-btn" data-id="' + type.room_type_id + '">' +
            escapeHtml(type.type_name) + "</button>";
    });

    filterBar.querySelectorAll(".filter-btn").forEach(function (btn) {
        btn.addEventListener("click", function () {
            filterBar.querySelectorAll(".filter-btn").forEach(function (b) {
                b.classList.remove("active");
            });
            btn.classList.add("active");
            selectedId = btn.dataset.id;
            showRooms();
        });
    });
}

// HTML for one room row
function roomRow(type) {
    const extra = getExtra(type.type_name);
    const left = Number(type.available_rooms);
    const soldOut = left === 0;
    const details = "room-details.html?id=" + type.room_type_id + linkQuery();

    let availText = left + (left === 1 ? " room" : " rooms");
    if (hasDates) availText += " left for your dates";
    if (soldOut) availText = hasDates ? "Sold out for your dates" : "Unavailable";

    const chips = extra.chips.map(function (c) { return "<li>" + c + "</li>"; }).join("");

    const bookButton = soldOut
        ? '<span class="btn sold-out">Sold Out</span>'
        : '<a href="' + details + '" class="btn btn-gold">Book Now</a>';

    return (
        '<article class="room-row">' +
            '<div class="card-img" style="background-image: url(\'' + extra.image + "'), " + extra.fallback + '"></div>' +
            '<div class="room-info">' +
                '<p class="room-tag">' + extra.tagline + "</p>" +
                "<h3>" + escapeHtml(type.type_name) + "</h3>" +
                '<p class="room-desc">' + escapeHtml(type.description) + "</p>" +
                '<ul class="chips">' +
                    "<li>" + type.capacity + " Guests</li>" + chips +
                    '<li class="chip-avail' + (soldOut ? " none" : "") + '">' + availText + "</li>" +
                "</ul>" +
                '<div class="room-foot">' +
                    '<p class="price">' + rupees(type.price_per_night) + " <span>/ night</span></p>" +
                    '<div class="room-actions">' +
                        '<a href="' + details + '" class="btn btn-outline-dark">Details</a>' +
                        bookButton +
                    "</div>" +
                "</div>" +
            "</div>" +
        "</article>"
    );
}

// show rooms that match the selected type and guest count
function showRooms() {
    const matching = allTypes.filter(function (type) {
        const typeOk = selectedId === "all" || String(type.room_type_id) === selectedId;
        const guestsOk = type.capacity >= guests;
        return typeOk && guestsOk;
    });

    roomList.innerHTML = matching.map(roomRow).join("");
    noRooms.style.display = matching.length === 0 ? "block" : "none";
}

loadRooms();