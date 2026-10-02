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

        const role = data.user.role;

        const welcome = document.getElementById("welcome");
        if (welcome) welcome.textContent = "Welcome, " + data.user.name;

        // pages shared by admin and manager need a dashboard link for each role
        const dashLink = document.getElementById("dashLink");
        if (dashLink) {
            dashLink.href = role === "admin" ? "/admin/dashboard.html" : "/employee/dashboard.html";
        }

        // links only managers should see
        if (role === "manager") {
            document.querySelectorAll(".manager-only").forEach(function (el) {
                el.style.display = "block";
            });
        }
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