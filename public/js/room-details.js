const params = new URLSearchParams(window.location.search);
const typeId = params.get("id");

const checkinInput = document.getElementById("checkin");
const checkoutInput = document.getElementById("checkout");
const guestsSelect = document.getElementById("guests");
const totalBox = document.getElementById("totalBox");
const nightsText = document.getElementById("nightsText");
const totalAmount = document.getElementById("totalAmount");
const availText = document.getElementById("availText");
const bookBtn = document.getElementById("bookBtn");

let room = null;

// load this room type from the API
async function loadRoom() {
  if (!typeId) return showNotFound();

  try {
    const response = await fetch("/api/rooms/types/" + typeId);
    if (!response.ok) return showNotFound();

    room = await response.json();
    showRoom();
    loadRelated();
  } catch (err) {
    showNotFound();
  }
}

function showNotFound() {
  document.querySelector(".details-main").innerHTML =
    '<p class="breadcrumb"><a href="rooms.html">&larr; Back to all rooms</a></p>' +
    '<h1 class="details-title">Room not found</h1>' +
    "<p>This room does not exist or could not be loaded.</p>";
  document.querySelector(".book-box").style.display = "none";
  document.querySelector(".related").style.display = "none";
}

// fill the page with data from MySQL plus the extra details
function showRoom() {
  const extra = getExtra(room.type_name);

  document.title = room.type_name + " | Innova Hotel";
  document.getElementById("roomName").textContent = room.type_name;
  document.getElementById("roomTagline").textContent = extra.tagline;
  document.getElementById("roomDesc").textContent = room.description;
  document.getElementById("roomPrice").textContent = rupees(
    room.price_per_night,
  );
  document.getElementById("roomImage").style.backgroundImage =
    "url('" + extra.image + "'), " + extra.fallback;

  document.getElementById("roomFacts").innerHTML =
    "<span>" +
    extra.size +
    "</span>" +
    "<span>Up to " +
    room.capacity +
    " guests</span>" +
    "<span>" +
    extra.bed +
    "</span>" +
    "<span>" +
    extra.floor +
    "</span>";

  const amenitiesList = document.getElementById("roomAmenities");
  extra.amenities.forEach(function (item) {
    const li = document.createElement("li");
    li.textContent = item;
    amenitiesList.appendChild(li);
  });

  // guest dropdown goes up to the room capacity
  for (let i = 1; i <= room.capacity; i++) {
    const option = document.createElement("option");
    option.value = i;
    option.textContent = i + (i === 1 ? " Guest" : " Guests");
    guestsSelect.appendChild(option);
  }

  // dates and guests sent from the previous page
  if (params.get("checkin")) checkinInput.value = params.get("checkin");
  if (params.get("checkout")) checkoutInput.value = params.get("checkout");
  if (params.get("guests") && parseInt(params.get("guests")) <= room.capacity) {
    guestsSelect.value = params.get("guests");
  }

  // the dates may have come from the previous page, so refresh the placeholders
  if (window.refreshDatePlaceholders) refreshDatePlaceholders();

  updateTotal();
  checkAvailability();
}

// nights x price
function updateTotal() {
  if (!room || !checkinInput.value || !checkoutInput.value) {
    totalBox.style.display = "none";
    return;
  }

  const oneDay = 1000 * 60 * 60 * 24;
  const nights =
    (new Date(checkoutInput.value) - new Date(checkinInput.value)) / oneDay;
  const price = Number(room.price_per_night);

  totalBox.style.display = "block";

  if (nights <= 0) {
    nightsText.textContent = "Check-out must be after check-in.";
    totalAmount.textContent = "-";
    return;
  }

  nightsText.textContent =
    nights + (nights === 1 ? " night" : " nights") + " x " + rupees(price);
  totalAmount.textContent = rupees(nights * price);
}

// ask the API if a room is free for the chosen dates
async function checkAvailability() {
  availText.textContent = "";
  availText.className = "avail-text";
  bookBtn.disabled = false;

  if (!room || !checkinInput.value || !checkoutInput.value) return;
  if (new Date(checkoutInput.value) <= new Date(checkinInput.value)) return;

  try {
    const url =
      "/api/rooms/types/" +
      typeId +
      "?checkin=" +
      checkinInput.value +
      "&checkout=" +
      checkoutInput.value;
    const response = await fetch(url);
    const data = await response.json();
    if (!response.ok) {
    availText.textContent = data.error || "Could not check availability.";
    availText.classList.add("none");
    return;
}

    if (Number(data.available_rooms) > 0) {
      availText.textContent =
        data.available_rooms + " available for these dates";
      availText.classList.add("ok");
    } else {
      availText.textContent = "Sold out for these dates. Try different dates.";
      availText.classList.add("none");
      bookBtn.disabled = true;
    }
  } catch (err) {
    availText.textContent = "";
  }
}

function onDatesChange() {
  updateTotal();
  checkAvailability();
}

// the note under Book Now depends on who is logged in
const bookNote = document.getElementById("bookNote");

async function updateBookNote() {
  if (!bookNote) return;

  try {
    const response = await fetch("/api/auth/me");
    const data = await response.json();

    if (!data.loggedIn) {
      bookNote.textContent = "Login is required to confirm a booking.";
      bookNote.style.display = "";
    } else if (data.user.role === "customer") {
      // a guest is already logged in, no need to say login is required
      bookNote.style.display = "none";
    } else {
      bookNote.textContent = "Please login with a guest account to book a room.";
      bookNote.style.display = "";
    }
  } catch (err) {
    // server unreachable: keep the default note
  }
}

checkinInput.addEventListener("change", function () {
  checkoutInput.min = checkinInput.value;
  onDatesChange();
});
checkoutInput.addEventListener("change", onDatesChange);

// no past dates
const todayDate = new Date().toISOString().split("T")[0];
checkinInput.min = todayDate;
checkoutInput.min = todayDate;

// Book Now (for now it checks the dates and goes to login)
// bookBtn.addEventListener("click", function () {
//     if (!checkinInput.value || !checkoutInput.value) {
//         alert("Please select check-in and check-out dates.");
//         return;
//     }
//     if (new Date(checkoutInput.value) <= new Date(checkinInput.value)) {
//         alert("Check-out must be after check-in.");
//         return;
//     }
//     window.location.href = "login.html";
// });

// Book Now: check dates, then check login
bookBtn.addEventListener("click", async function () {
  if (!checkinInput.value || !checkoutInput.value) {
    alert("Please select check-in and check-out dates.");
    return;
  }
  if (new Date(checkoutInput.value) <= new Date(checkinInput.value)) {
    alert("Check-out must be after check-in.");
    return;
  }
  if (!guestsSelect.value) {
    alert("Please choose the number of guests.");
    return;
  }

  try {
    const response = await fetch("/api/auth/me");
    const data = await response.json();

    // not logged in: go to login, then come back to this room with the same dates
    if (!data.loggedIn) {
      const back =
        "room-details.html?id=" +
        typeId +
        "&checkin=" +
        checkinInput.value +
        "&checkout=" +
        checkoutInput.value +
        "&guests=" +
        guestsSelect.value;
      window.location.href = "login.html?next=" + encodeURIComponent(back);
      return;
    }

    if (data.user.role !== "customer") {
      alert("Please login with a guest account to book a room.");
      return;
    }

    const bookResponse = await fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room_type_id: typeId,
        checkin: checkinInput.value,
        checkout: checkoutInput.value,
        guests: guestsSelect.value,
      }),
    });
    const bookData = await bookResponse.json();

    if (bookResponse.ok) {
      alert(bookData.message + "\nTotal: " + rupees(bookData.total));
      window.location.href = "customer/my-bookings.html";
    } else {
      alert(bookData.error || "Booking failed.");
      checkAvailability();
    }
  } catch (err) {
    alert("Could not reach the server.");
  }
});

// the "other rooms" cards at the bottom
async function loadRelated() {
  try {
    const response = await fetch("/api/rooms/types");
    const types = await response.json();
    const box = document.getElementById("relatedRooms");

    types.forEach(function (other) {
      if (other.room_type_id === room.room_type_id) return;
      const extra = getExtra(other.type_name);

      const link = document.createElement("a");
      link.className = "related-card";
      link.href = "room-details.html?id=" + other.room_type_id;
      link.innerHTML =
        '<div class="related-img" style="background-image: url(\'' +
        extra.image +
        "'), " +
        extra.fallback +
        '"></div>' +
        '<div class="related-body"><h4>' +
        escapeHtml(other.type_name) +
        "</h4>" +
        "<p>" +
        rupees(other.price_per_night) +
        " / night</p></div>";
      box.appendChild(link);
    });
  } catch (err) {
    document.querySelector(".related").style.display = "none";
  }
}

loadRoom();
updateBookNote();
