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

// send JSON to the server with fetch()
async function postJson(url, data) {
    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
    });
    const body = await response.json().catch(function () { return {}; });
    return { ok: response.ok, body: body };
}

// page to open after login (set by the Book Now button), only simple local pages
function getNext() {
    const next = new URLSearchParams(window.location.search).get("next");
    if (next && /^[A-Za-z0-9_\-\/]+\.html(\?[A-Za-z0-9_=&\-]*)?$/.test(next)) {
        return next;
    }
    return null;
}

// keep the "next" page when the guest switches from login to register
const registerLink = document.getElementById("registerLink");
if (registerLink && getNext()) {
    registerLink.href = "register.html?next=" + encodeURIComponent(getNext());
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- Guest login ----------
const loginForm = document.getElementById("loginForm");

if (loginForm) {
    loginForm.addEventListener("submit", async function (e) {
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

        const button = loginForm.querySelector("button[type=submit]");
        button.disabled = true;

        try {
            const result = await postJson("/api/auth/login", { email: email, password: password });
            if (result.ok) {
                window.location.href = getNext() || "/" + result.body.redirect;
            } else {
                showMessage(result.body.error || "Login failed.", "error-box");
                button.disabled = false;
            }
        } catch (err) {
            showMessage("Could not reach the server.", "error-box");
            button.disabled = false;
        }
    });
}

// ---------- Staff login ----------
const staffForm = document.getElementById("staffLoginForm");

if (staffForm) {
    staffForm.addEventListener("submit", async function (e) {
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

        const button = staffForm.querySelector("button[type=submit]");
        button.disabled = true;

        try {
            const result = await postJson("/api/auth/staff-login", { username: username, password: password });
            if (result.ok) {
                window.location.href = "/" + result.body.redirect;
            } else {
                showMessage(result.body.error || "Login failed.", "error-box");
                button.disabled = false;
            }
        } catch (err) {
            showMessage("Could not reach the server.", "error-box");
            button.disabled = false;
        }
    });
}

// ---------- Register form ----------
const registerForm = document.getElementById("registerForm");

if (registerForm) {
    registerForm.addEventListener("submit", async function (e) {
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

        const button = registerForm.querySelector("button[type=submit]");
        button.disabled = true;

        try {
            const result = await postJson("/api/auth/register", {
                name: name, email: email, phone: phone, password: password
            });

            if (result.ok) {
                showMessage(result.body.message + " Redirecting...", "success-box");
                setTimeout(function () {
                    window.location.href = getNext() || "/" + result.body.redirect;
                }, 800);
            } else {
                showMessage(result.body.error || "Registration failed.", "error-box");
                button.disabled = false;
            }
        } catch (err) {
            showMessage("Could not reach the server.", "error-box");
            button.disabled = false;
        }
    });
}