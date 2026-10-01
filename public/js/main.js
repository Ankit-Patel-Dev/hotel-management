// navbar turns solid when the page is scrolled
const navbar = document.getElementById("navbar");

function checkScroll() {
    if (window.scrollY > 60) {
        navbar.classList.add("scrolled");
    } else {
        navbar.classList.remove("scrolled");
    }
}

window.addEventListener("scroll", checkScroll);
checkScroll();

// mobile menu open/close
const menuToggle = document.getElementById("menuToggle");
const navLinks = document.getElementById("navLinks");

menuToggle.addEventListener("click", function () {
    navLinks.classList.toggle("open");
});

// booking bar: cannot pick a past date
const checkin = document.getElementById("checkin");
const checkout = document.getElementById("checkout");

if (checkin && checkout) {
    const today = new Date().toISOString().split("T")[0];
    checkin.min = today;
    checkout.min = today;

    checkin.addEventListener("change", function () {
        checkout.min = checkin.value;
    });
}

// navbar: show the user's name and Logout when logged in
(async function () {
    const box = document.querySelector(".auth-buttons");
    if (!box) return;

    try {
        const response = await fetch("/api/auth/me");
        const data = await response.json();
        if (!data.loggedIn) return;

        const user = data.user;
        const dashboards = {
            admin: "/admin/dashboard.html",
            manager: "/employee/dashboard.html",
            receptionist: "/employee/dashboard.html",
            customer: "/customer/dashboard.html"
        };

        async function logout(e) {
            if (e) e.preventDefault();
            await fetch("/api/auth/logout", { method: "POST" });
            window.location.href = "/index.html";
        }

        // desktop buttons
        const nameLink = document.createElement("a");
        nameLink.href = dashboards[user.role];
        nameLink.className = "link-login";
        nameLink.textContent = user.name.split(" ")[0];

        const logoutButton = document.createElement("button");
        logoutButton.className = "btn btn-gold";
        logoutButton.textContent = "Logout";
        logoutButton.addEventListener("click", logout);

        box.innerHTML = "";
        box.appendChild(nameLink);
        box.appendChild(logoutButton);

        // mobile menu links
        document.querySelectorAll("#navLinks .mobile-only").forEach(function (link, i) {
            if (i === 0) {
                link.textContent = "My Account";
                link.href = dashboards[user.role];
            } else {
                link.textContent = "Logout";
                link.href = "#";
                link.addEventListener("click", logout);
            }
        });
    } catch (err) {
        // if the server is not reachable, keep the Login / Register buttons
    }
})();