// extra details that are not in the database, matched by room type name
const roomExtras = {
    standard: {
        tagline: "Comfort Essentials",
        size: "28 sq m",
        bed: "Queen Bed",
        floor: "Floors 1-2",
        image: "images/rooms/standard.jpg",
        fallback: "linear-gradient(135deg, #4a5d7e, #1c2b4a)",
        chips: ["28 sq m", "Queen Bed", "Free Wi-Fi", "AC"],
        amenities: ["Air conditioning", "Free Wi-Fi", "Flat-screen TV", "Daily housekeeping", "Attached bathroom", "Tea and coffee maker"]
    },
    deluxe: {
        tagline: "Balcony and City View",
        size: "38 sq m",
        bed: "King Bed",
        floor: "Floors 2-3",
        image: "images/rooms/deluxe.jpg",
        fallback: "linear-gradient(135deg, #6b5b45, #2b2118)",
        chips: ["38 sq m", "King Bed", "Balcony", "Mini Bar"],
        amenities: ["Private balcony", "Air conditioning", "Free Wi-Fi", "Smart TV", "Work desk", "Mini bar", "Premium toiletries"]
    },
    executive: {
        tagline: "Space to Live and Work",
        size: "60 sq m",
        bed: "King Bed + Sofa Bed",
        floor: "Floor 3",
        image: "images/rooms/executive.jpg",
        fallback: "linear-gradient(135deg, #3d5a52, #14262b)",
        chips: ["60 sq m", "Living Area", "Bathtub", "Breakfast"],
        amenities: ["Separate living area", "Air conditioning", "Free Wi-Fi", "Smart TV", "Mini bar", "Bathtub", "Complimentary breakfast", "Priority room service"]
    },
    presidential: {
        tagline: "Our Finest Suite",
        size: "110 sq m",
        bed: "King Bed + 2 Twin Beds",
        floor: "Floor 4",
        image: "images/rooms/presidential.jpg",
        fallback: "linear-gradient(135deg, #5a3d4a, #26141b)",
        chips: ["110 sq m", "Private Dining", "Workspace", "Butler Service"],
        amenities: ["Private dining area", "Dedicated workspace", "Large living area", "Air conditioning", "Free Wi-Fi", "Smart TV", "Jacuzzi bathtub", "Complimentary breakfast", "Airport pickup", "24/7 butler service"]
    }
};

// used when an admin adds a new room type later
const defaultExtra = {
    tagline: "Comfortable Stay",
    size: "-",
    bed: "-",
    floor: "-",
    image: "images/rooms/standard.jpg",
    fallback: "linear-gradient(135deg, #4a5d7e, #1c2b4a)",
    chips: ["Free Wi-Fi", "AC"],
    amenities: ["Air conditioning", "Free Wi-Fi", "Daily housekeeping"]
};

// "Executive Suite" -> "executive"
function getExtra(typeName) {
    const key = typeName.toLowerCase().split(" ")[0];
    return roomExtras[key] || defaultExtra;
}

// MySQL sends DECIMAL as text ("6000.00"), so convert it to a number first
function rupees(amount) {
    return "\u20B9" + Number(amount).toLocaleString("en-IN");
}

// stops database text from being treated as HTML
function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text || "";
    return div.innerHTML;
}