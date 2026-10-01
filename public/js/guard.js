// runs on protected pages: checks login and role, fills the name, handles logout
(async function () {
    const allowed = (document.body.dataset.roles || "").split(",");

    try {
        const response = await fetch("/api/auth/me");
        const data = await response.json();

        if (!data.loggedIn || !allowed.includes(data.user.role)) {
            window.location.href = allowed.includes("customer") ? "/login.html" : "/staff-login.html";
            return;
        }

        const welcome = document.getElementById("welcome");
        if (welcome) welcome.textContent = "Welcome, " + data.user.name;
    } catch (err) {
        window.location.href = "/login.html";
    }

    const logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", async function () {
            await fetch("/api/auth/logout", { method: "POST" });
            window.location.href = "/index.html";
        });
    }
})();