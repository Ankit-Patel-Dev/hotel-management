// static room data (in Phase 5 this comes from MySQL through the API)
const rooms = {
    standard: {
        name: "Standard Room",
        tagline: "Comfort Essentials",
        price: 6000,
        capacity: 2,
        size: "28 sq m",
        bed: "Queen Bed",
        floor: "Floors 1-2",
        image: "images/rooms/standard.jpg",
        fallback: "linear-gradient(135deg, #4a5d7e, #1c2b4a)",
        desc: "A calm, well-kept room with everything needed for a comfortable stay. Ideal for solo travellers and couples visiting for work or a short break.",
        amenities: ["Air conditioning", "Free Wi-Fi", "Flat-screen TV", "Daily housekeeping", "Attached bathroom", "Tea and coffee maker"]
    },
    deluxe: {
        name: "Deluxe Room",
        tagline: "Balcony and City View",
        price: 9500,
        capacity: 2,
        size: "38 sq m",
        bed: "King Bed",
        floor: "Floors 2-3",
        image: "images/rooms/deluxe.jpg",
        fallback: "linear-gradient(135deg, #6b5b45, #2b2118)",
        desc: "A spacious room with a private balcony and a view of the city. Soft lighting, a work desk and a premium bathroom make it a favourite for longer stays.",
        amenities: ["Private balcony", "Air conditioning", "Free Wi-Fi", "Smart TV", "Work desk", "Mini bar", "Premium toiletries"]
    },
    executive: {
        name: "Executive Suite",
        tagline: "Space to Live and Work",
        price: 15000,
        capacity: 4,
        size: "60 sq m",
        bed: "King Bed + Sofa Bed",
        floor: "Floor 3",
        image: "images/rooms/executive.jpg",
        fallback: "linear-gradient(135deg, #3d5a52, #14262b)",
        desc: "A premium suite with a separate living area, ideal for families and business guests. Enjoy extra space, modern amenities and priority service.",
        amenities: ["Separate living area", "Air conditioning", "Free Wi-Fi", "Smart TV", "Mini bar", "Bathtub", "Complimentary breakfast", "Priority room service"]
    },
    presidential: {
        name: "Presidential Suite",
        tagline: "Our Finest Suite",
        price: 25000,
        capacity: 6,
        size: "110 sq m",
        bed: "King Bed + 2 Twin Beds",
        floor: "Floor 4",
        image: "images/rooms/presidential.jpg",
        fallback: "linear-gradient(135deg, #5a3d4a, #26141b)",
        desc: "The most luxurious stay we offer. A large living area, private dining space and a dedicated workspace, with personal service throughout your visit.",
        amenities: ["Private dining area", "Dedicated workspace", "Large living area", "Air conditioning", "Free Wi-Fi", "Smart TV", "Jacuzzi bathtub", "Complimentary breakfast", "Airport pickup", "24/7 butler service"]
    }
};

// find which room to show from the URL (?type=deluxe)
const params = new URLSearchParams(window.location.search);
const type = params.get("type");
const room = rooms[type] || rooms.standard;

// fill the page
document.title = room.name + " | Innova Hotel";
document.getElementById("roomName").textContent = room.name;
document.getElementById("roomTagline").textContent = room.tagline;
document.getElementById("roomDesc").textContent = room.desc;
document.getElementById("roomPrice").textContent = "\u20B9" + room.price.toLocaleString("en-IN");
document.getElementById("roomImage").style.backgroundImage =
    "url('" + room.image + "'), " + room.fallback;

document.getElementById("roomFacts").innerHTML =
    "<span>" + room.size + "</span>" +
    "<span>Up to " + room.capacity + " guests</span>" +
    "<span>" + room.bed + "</span>" +
    "<span>" + room.floor + "</span>";

const amenitiesList = document.getElementById("roomAmenities");
room.amenities.forEach(function (item) {
    const li = document.createElement("li");
    li.textContent = item;
    amenitiesList.appendChild(li);
});

// guest dropdown goes up to the room capacity
const guestsSelect = document.getElementById("guests");
for (let i = 1; i <= room.capacity; i++) {
    const option = document.createElement("option");
    option.value = i;
    option.textContent = i + (i === 1 ? " Guest" : " Guests");
    guestsSelect.appendChild(option);
}

// fill dates and guests sent from the previous page
const checkinInput = document.getElementById("checkin");
const checkoutInput = document.getElementById("checkout");

if (params.get("checkin")) checkinInput.value = params.get("checkin");
if (params.get("checkout")) checkoutInput.value = params.get("checkout");
if (params.get("guests") && parseInt(params.get("guests")) <= room.capacity) {
    guestsSelect.value = params.get("guests");
}

// calculate nights and total price
const totalBox = document.getElementById("totalBox");
const nightsText = document.getElementById("nightsText");
const totalAmount = document.getElementById("totalAmount");

function updateTotal() {
    if (!checkinInput.value || !checkoutInput.value) {
        totalBox.style.display = "none";
        return;
    }

    const oneDay = 1000 * 60 * 60 * 24;
    const nights = (new Date(checkoutInput.value) - new Date(checkinInput.value)) / oneDay;

    if (nights <= 0) {
        totalBox.style.display = "block";
        nightsText.textContent = "Check-out must be after check-in.";
        totalAmount.textContent = "-";
        return;
    }

    totalBox.style.display = "block";
    nightsText.textContent = nights + (nights === 1 ? " night" : " nights") +
        " x \u20B9" + room.price.toLocaleString("en-IN");
    totalAmount.textContent = "\u20B9" + (nights * room.price).toLocaleString("en-IN");
}

checkinInput.addEventListener("change", updateTotal);
checkoutInput.addEventListener("change", updateTotal);
updateTotal();

// Book Now (for now it only checks the dates and goes to login)
document.getElementById("bookBtn").addEventListener("click", function () {
    if (!checkinInput.value || !checkoutInput.value) {
        alert("Please select check-in and check-out dates.");
        return;
    }
    if (new Date(checkoutInput.value) <= new Date(checkinInput.value)) {
        alert("Check-out must be after check-in.");
        return;
    }
    window.location.href = "login.html";
});