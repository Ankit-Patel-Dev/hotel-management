// read dates and guests sent from the home page booking bar
const params = new URLSearchParams(window.location.search);

const checkinInput = document.getElementById("checkin");
const checkoutInput = document.getElementById("checkout");
const guestsInput = document.getElementById("guests");

if (params.get("checkin")) checkinInput.value = params.get("checkin");
if (params.get("checkout")) checkoutInput.value = params.get("checkout");
if (params.get("guests")) guestsInput.value = params.get("guests");

const guests = parseInt(guestsInput.value) || 1;
let selectedType = "all";

const cards = document.querySelectorAll(".room-card");
const noRooms = document.getElementById("noRooms");

// show only rooms that match the type button and the guest count
function applyFilters() {
    let shown = 0;

    cards.forEach(function (card) {
        const typeOk = selectedType === "all" || card.dataset.type === selectedType;
        const guestsOk = parseInt(card.dataset.capacity) >= guests;

        if (typeOk && guestsOk) {
            card.style.display = "";
            shown++;
        } else {
            card.style.display = "none";
        }
    });

    noRooms.style.display = shown === 0 ? "block" : "none";
}

document.querySelectorAll(".filter-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
        document.querySelectorAll(".filter-btn").forEach(function (b) {
            b.classList.remove("active");
        });
        btn.classList.add("active");
        selectedType = btn.dataset.type;
        applyFilters();
    });
});

// pass the dates to the details page
document.querySelectorAll(".room-link").forEach(function (link) {
    const extra = new URLSearchParams({
        checkin: checkinInput.value,
        checkout: checkoutInput.value,
        guests: guestsInput.value
    });
    link.href = link.getAttribute("href") + "&" + extra.toString();
});

applyFilters();