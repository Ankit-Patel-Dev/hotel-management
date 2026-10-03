// the photos shown on the page (the files are in public/images/gallery/)
const photos = [
    { file: "rooms-01-standard.jpg", category: "rooms", title: "Standard Room", text: "Queen bed, warm lighting and free Wi-Fi" },
    { file: "rooms-02-deluxe-balcony.jpg", category: "rooms", title: "Deluxe Room", text: "A balcony with a view of the city" },
    { file: "rooms-03-executive-living.jpg", category: "rooms", title: "Executive Suite", text: "A separate living area for families and business guests" },
    { file: "rooms-04-presidential.jpg", category: "rooms", title: "Presidential Suite", text: "Our finest suite, with private dining and a workspace" },
    { file: "rooms-05-bathroom.jpg", category: "rooms", title: "Bathroom", text: "Clean, modern and well stocked" },

    { file: "dining-01-restaurant.jpg", category: "dining", title: "Restaurant", text: "A calm place for lunch and dinner" },
    { file: "dining-02-breakfast.jpg", category: "dining", title: "Breakfast", text: "A fresh start to every morning" },
    { file: "dining-03-room-service.jpg", category: "dining", title: "Room Service", text: "Food and drinks brought to your room" },

    { file: "facility-01-lobby.jpg", category: "facilities", title: "Lobby", text: "Your first welcome at Innova" },
    { file: "facility-02-reception.jpg", category: "facilities", title: "Reception", text: "Open 24 hours, every day" },
    { file: "facility-03-spa.jpg", category: "facilities", title: "Spa", text: "Relax with a spa session" },
    { file: "facility-04-airport-car.jpg", category: "facilities", title: "Airport Pickup", text: "A hotel car waiting for you" },

    { file: "exterior-01-front-day.jpg", category: "exterior", title: "The Hotel", text: "Innova Hotel by day" },
    { file: "exterior-02-evening.jpg", category: "exterior", title: "Evening", text: "The hotel lit up at dusk" },
    { file: "exterior-03-entrance.jpg", category: "exterior", title: "Entrance", text: "Welcome to Innova" }
];

const grid = document.getElementById("galleryGrid");
const filterBar = document.getElementById("filterBar");

const box = document.getElementById("lightbox");
const boxImage = document.getElementById("lbImage");
const boxTitle = document.getElementById("lbTitle");
const boxText = document.getElementById("lbText");
const boxCount = document.getElementById("lbCount");
const closeBtn = document.getElementById("lbClose");

let visible = photos;   // photos for the selected category
let current = 0;        // index of the photo open in the viewer
let lastTile = null;    // tile to focus again when the viewer closes

// draw the grid for one category
function showGrid(category) {
    visible = category === "all"
        ? photos
        : photos.filter(function (p) { return p.category === category; });

    grid.innerHTML = "";

    visible.forEach(function (photo, index) {
        const tile = document.createElement("button");
        tile.type = "button";
        tile.className = "tile";
        tile.setAttribute("aria-label", "Open photo: " + photo.title);

        const img = document.createElement("img");
        img.src = "images/gallery/" + photo.file;
        img.alt = photo.title + ". " + photo.text;
        img.loading = "lazy";
        img.decoding = "async";
        // if a file is missing, hide the broken icon and keep the gradient
        img.addEventListener("error", function () { img.style.display = "none"; });

        const caption = document.createElement("span");
        caption.className = "tile-caption";
        caption.textContent = photo.title;

        tile.appendChild(img);
        tile.appendChild(caption);
        tile.addEventListener("click", function () { openViewer(index, tile); });
        grid.appendChild(tile);
    });
}

// ---------- viewer ----------
function updateViewer() {
    const photo = visible[current];

    boxImage.style.display = "";
    boxImage.src = "images/gallery/" + photo.file;
    boxImage.alt = photo.title + ". " + photo.text;
    boxTitle.textContent = photo.title;
    boxText.textContent = photo.text;
    boxCount.textContent = (current + 1) + " / " + visible.length;
}

function openViewer(index, tile) {
    current = index;
    lastTile = tile;
    updateViewer();

    box.classList.add("open");
    box.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";   // the page behind does not scroll
    closeBtn.focus();
}

function closeViewer() {
    box.classList.remove("open");
    box.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (lastTile) lastTile.focus();
}

function step(direction) {
    current = (current + direction + visible.length) % visible.length;
    updateViewer();
}

boxImage.addEventListener("error", function () { boxImage.style.display = "none"; });

closeBtn.addEventListener("click", closeViewer);
document.getElementById("lbPrev").addEventListener("click", function () { step(-1); });
document.getElementById("lbNext").addEventListener("click", function () { step(1); });

// click on the dark area around the photo closes the viewer
box.addEventListener("click", function (e) {
    if (e.target === box) closeViewer();
});

// keyboard: Esc closes, arrow keys move
document.addEventListener("keydown", function (e) {
    if (!box.classList.contains("open")) return;

    if (e.key === "Escape") closeViewer();
    if (e.key === "ArrowRight") step(1);
    if (e.key === "ArrowLeft") step(-1);
});

// swipe left or right on a phone
let touchStartX = 0;

box.addEventListener("touchstart", function (e) {
    touchStartX = e.changedTouches[0].clientX;
}, { passive: true });

box.addEventListener("touchend", function (e) {
    const moved = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(moved) > 50) step(moved < 0 ? 1 : -1);
}, { passive: true });

// ---------- filter buttons ----------
filterBar.addEventListener("click", function (e) {
    const btn = e.target.closest(".filter-btn");
    if (!btn) return;

    filterBar.querySelectorAll(".filter-btn").forEach(function (b) {
        b.classList.remove("active");
    });
    btn.classList.add("active");
    showGrid(btn.dataset.cat);
});

showGrid("all");