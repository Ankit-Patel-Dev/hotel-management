// builds the sidebar links for the logged-in role, plus the phone menu button
(async function () {
    const nav = document.getElementById("sideNav");
    if (!nav) return;

    // menu button: only visible on phones (the CSS hides it on desktop)
    const aside = nav.closest(".sidebar");
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "side-toggle";
    toggle.setAttribute("aria-label", "Menu");
    toggle.innerHTML = "&#9776;";
    toggle.addEventListener("click", function () {
        aside.classList.toggle("open");
    });
    aside.insertBefore(toggle, nav);

    try {
        const data = await (await fetch("/api/auth/me")).json();
        if (!data.loggedIn) return;

        const role = data.user.role;
        const all = ["admin", "manager", "receptionist"];
        const dashboard = role === "admin" ? "/admin/dashboard.html" : "/employee/dashboard.html";

        // [label, link, who can see it]
        const links = [
            ["Dashboard", dashboard, all],
            ["Bookings", "/employee/bookings.html", all],
            ["Guest Movement", "/employee/movement.html", all],
            ["Payments", "/employee/payments.html", all],
            ["Services", "/employee/services.html", all],
            ["Customers", "/admin/customers.html", all],
            ["Rooms", "/admin/rooms.html", all],
            ["Room Types", "/admin/room-types.html", ["admin"]],
            ["Employees", "/admin/employees.html", ["admin", "manager"]],
            ["Reports", "/admin/reports.html", ["admin", "manager"]],
            ["Service Catalog", "/admin/services.html", ["admin", "manager"]]
        ];

        nav.innerHTML = links
            .filter(function (l) { return l[2].includes(role); })
            .map(function (l) {
                const active = window.location.pathname === l[1] ? ' class="active"' : "";
                return '<a href="' + l[1] + '"' + active + ">" + l[0] + "</a>";
            })
            .join("");

        // In / Out switch for every staff role (own file, see access-toggle.js)
        const accessScript = document.createElement("script");
        accessScript.src = "/js/access-toggle.js";
        document.body.appendChild(accessScript);
    } catch (err) {
        // the page still works without the sidebar links
    }
})();