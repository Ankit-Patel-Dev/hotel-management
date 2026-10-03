// contact form: checks the fields in the browser and shows a thank-you message
const form = document.getElementById("contactForm");
const messageBox = document.getElementById("formMessage");
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function showError(id, text) {
    document.getElementById(id + "Error").textContent = text;
    document.getElementById(id).classList.add("invalid");
}

function clearErrors() {
    form.querySelectorAll(".error").forEach(function (e) { e.textContent = ""; });
    form.querySelectorAll(".invalid").forEach(function (i) { i.classList.remove("invalid"); });
    messageBox.className = "form-message";
    messageBox.textContent = "";
}

form.addEventListener("submit", function (e) {
    e.preventDefault();
    clearErrors();

    const name = document.getElementById("cName").value.trim();
    const email = document.getElementById("cEmail").value.trim();
    const phone = document.getElementById("cPhone").value.trim();
    const subject = document.getElementById("cSubject").value;
    const message = document.getElementById("cMessage").value.trim();
    let ok = true;

    if (name.length < 3) {
        showError("cName", "Enter your name.");
        ok = false;
    }
    if (!emailPattern.test(email)) {
        showError("cEmail", "Enter a valid email address.");
        ok = false;
    }
    // the phone number is optional, but if it is typed it must be 10 digits
    if (phone !== "" && !/^[0-9]{10}$/.test(phone)) {
        showError("cPhone", "Enter a 10-digit phone number.");
        ok = false;
    }
    if (subject === "") {
        showError("cSubject", "Choose a subject.");
        ok = false;
    }
    if (message.length < 10) {
        showError("cMessage", "Write at least 10 characters.");
        ok = false;
    }
    if (!ok) return;

    // there is no contact table in the database, so nothing is sent or saved here
    messageBox.className = "form-message success-box";
    messageBox.textContent = "Thank you, " + name + ". Your message has been noted.";
    form.reset();
});