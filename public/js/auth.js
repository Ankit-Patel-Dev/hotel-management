// show / hide password
document.querySelectorAll(".pass-toggle").forEach(function (btn) {
    btn.addEventListener("click", function () {
        const input = document.getElementById(btn.dataset.target);
        if (input.type === "password") {
            input.type = "text";
            btn.textContent = "Hide";
        } else {
            input.type = "password";
            btn.textContent = "Show";
        }
    });
});

// helpers
function showError(id, message) {
    document.getElementById(id + "Error").textContent = message;
    document.getElementById(id).classList.add("invalid");
}

function clearErrors(form) {
    form.querySelectorAll(".error").forEach(function (e) { e.textContent = ""; });
    form.querySelectorAll("input").forEach(function (i) { i.classList.remove("invalid"); });
    const box = document.getElementById("formMessage");
    box.className = "form-message";
    box.textContent = "";
}

function showMessage(text, type) {
    const box = document.getElementById("formMessage");
    box.className = "form-message " + type;
    box.textContent = text;
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- Guest login ----------
const loginForm = document.getElementById("loginForm");

if (loginForm) {
    loginForm.addEventListener("submit", function (e) {
        e.preventDefault();
        clearErrors(loginForm);

        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;
        let ok = true;

        if (!emailPattern.test(email)) {
            showError("email", "Enter a valid email address.");
            ok = false;
        }
        if (password === "") {
            showError("password", "Enter your password.");
            ok = false;
        }
        if (!ok) return;

        // Phase 6: send email and password to /api/auth/login with fetch()
        showMessage("Form is valid. Login will work once the backend is connected.", "success-box");
    });
}

// ---------- Staff login ----------
const staffForm = document.getElementById("staffLoginForm");

if (staffForm) {
    staffForm.addEventListener("submit", function (e) {
        e.preventDefault();
        clearErrors(staffForm);

        const username = document.getElementById("username").value.trim();
        const password = document.getElementById("password").value;
        let ok = true;

        if (username === "") {
            showError("username", "Enter your username.");
            ok = false;
        } else if (username.includes("@")) {
            showError("username", "Staff sign in with a username, not an email.");
            ok = false;
        }
        if (password === "") {
            showError("password", "Enter your password.");
            ok = false;
        }
        if (!ok) return;

        // Phase 6: send username and password to /api/auth/staff-login with fetch()
        showMessage("Form is valid. Staff login will work once the backend is connected.", "success-box");
    });
}

// ---------- Register form ----------
const registerForm = document.getElementById("registerForm");

if (registerForm) {
    registerForm.addEventListener("submit", function (e) {
        e.preventDefault();
        clearErrors(registerForm);

        const name = document.getElementById("name").value.trim();
        const email = document.getElementById("email").value.trim();
        const phone = document.getElementById("phone").value.trim();
        const password = document.getElementById("password").value;
        const confirmPassword = document.getElementById("confirmPassword").value;
        let ok = true;

        if (name.length < 3) {
            showError("name", "Enter your full name.");
            ok = false;
        }
        if (!emailPattern.test(email)) {
            showError("email", "Enter a valid email address.");
            ok = false;
        }
        if (!/^[0-9]{10}$/.test(phone)) {
            showError("phone", "Enter a 10-digit phone number.");
            ok = false;
        }
        if (password.length < 6) {
            showError("password", "Password must be at least 6 characters.");
            ok = false;
        }
        if (confirmPassword !== password || confirmPassword === "") {
            showError("confirmPassword", "Passwords do not match.");
            ok = false;
        }
        if (!ok) return;

        // Phase 6: send name, email, phone, password to /api/auth/register with fetch()
        showMessage("Form is valid. Registration will save to MySQL once the backend is connected.", "success-box");
    });
}