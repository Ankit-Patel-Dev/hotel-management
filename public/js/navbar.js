// shared navbar: draws the same links on every public and customer page
(function () {
  const navbar = document.getElementById("navbar");
  if (!navbar) return;

  const KEY = "innovaUser";
  const path =
    window.location.pathname === "/" ? "/index.html" : window.location.pathname;

  // the room details page belongs to the Rooms link
  const here = path === "/room-details.html" ? "/rooms.html" : path;

  // only the home page has the transparent navbar over the video, every other page is solid
  if (here !== "/index.html") navbar.classList.add("solid");
  const mainLinks = [
    ["Home", "/index.html"],
    ["Rooms", "/rooms.html"],
    ["Services", "/services.html"],
    ["Gallery", "/gallery.html"],
    ["Contact", "/contact.html"],
    ["About", "/about.html"],
  ];

  // links shown for each kind of user (these only decide what is displayed,
  // the server checks the role again on every request)
  function accountLinks(user) {
    if (user.role === "customer") {
      return [
        ["Dashboard", "/customer/dashboard.html"],
        ["My Bookings", "/customer/my-bookings.html"],
        ["Payments", "/customer/payments.html"],
        ["Request Service", "/customer/services.html"],
        ["Profile", "/customer/profile.html"],
      ];
    }
    if (user.role === "admin")
      return [["Admin Dashboard", "/admin/dashboard.html"]];
    return [["Staff Dashboard", "/employee/dashboard.html"]];
  }

  // text from the database must never be treated as HTML
  function esc(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  function link(label, href, mobileOnly) {
    const classes = [];
    if (href === here) classes.push("active");
    if (mobileOnly) classes.push("mobile-only");
    const attr = classes.length ? ' class="' + classes.join(" ") + '"' : "";
    return '<a href="' + href + '"' + attr + ">" + label + "</a>";
  }

  function render(user) {
    let mobile = "";
    let desktop = "";

    if (user) {
      const links = accountLinks(user);
      const first = esc(String(user.name).split(" ")[0]);

      mobile =
        '<span class="nav-label mobile-only">My Account</span>' +
        links
          .map(function (l) {
            return link(l[0], l[1], true);
          })
          .join("") +
        '<a href="#" class="mobile-only" data-logout>Logout</a>';

      desktop =
        '<div class="account" id="account">' +
        '<button type="button" class="account-btn" id="accountBtn" aria-haspopup="true" aria-expanded="false">' +
        first +
        " &#9662;</button>" +
        '<div class="account-menu" id="accountMenu">' +
        links
          .map(function (l) {
            return link(l[0], l[1], false);
          })
          .join("") +
        '<div class="menu-sep"></div>' +
        '<button type="button" data-logout>Logout</button>' +
        "</div>" +
        "</div>";
    } else {
      mobile =
        link("Login", "/login.html", true) +
        link("Register", "/register.html", true);
      desktop =
        '<a href="/login.html" class="link-login">Login</a>' +
        '<a href="/register.html" class="btn btn-gold">Register</a>';
    }

    navbar.innerHTML =
      '<a href="/index.html" class="logo">INNOVA<span>LUXURY HOTEL</span></a>' +
      '<nav class="nav-links" id="navLinks">' +
      mainLinks
        .map(function (l) {
          return link(l[0], l[1], false);
        })
        .join("") +
      mobile +
      "</nav>" +
      '<div class="auth-buttons">' +
      desktop +
      "</div>" +
      '<button type="button" class="menu-toggle" id="menuToggle" aria-label="Menu" aria-expanded="false">&#9776;</button>';

    wire();
  }

  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (err) {
      // go to the home page anyway
    }
    try {
      sessionStorage.removeItem(KEY);
    } catch (err) {}
    window.location.href = "/index.html";
  }

  // buttons that exist after every render
  function wire() {
    const navLinks = document.getElementById("navLinks");
    const toggle = document.getElementById("menuToggle");

    // phone menu
    toggle.addEventListener("click", function () {
      const open = navLinks.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });

    navLinks.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        navLinks.classList.remove("open");
      });
    });

    // account dropdown
    const account = document.getElementById("account");
    if (account) {
      const button = document.getElementById("accountBtn");
      button.addEventListener("click", function () {
        const open = account.classList.toggle("open");
        button.setAttribute("aria-expanded", open ? "true" : "false");
      });
    }

    navbar.querySelectorAll("[data-logout]").forEach(function (el) {
      el.addEventListener("click", function (e) {
        e.preventDefault();
        logout();
      });
    });
  }

  // close the dropdown by clicking outside it or pressing Esc (added only once)
  function closeAccount() {
    const account = document.getElementById("account");
    if (!account) return;
    account.classList.remove("open");
    document
      .getElementById("accountBtn")
      .setAttribute("aria-expanded", "false");
  }

  document.addEventListener("click", function (e) {
    const account = document.getElementById("account");
    if (account && !account.contains(e.target)) closeAccount();
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeAccount();
  });

  // the navbar turns solid when the page is scrolled (used by the home page)
  function onScroll() {
    navbar.classList.toggle("scrolled", window.scrollY > 60);
  }
  window.addEventListener("scroll", onScroll);
  onScroll();

  // ---------- login state ----------
  function cachedUser() {
    try {
      return JSON.parse(sessionStorage.getItem(KEY));
    } catch (err) {
      return null;
    }
  }

  let current = cachedUser(); // { name, role } or null
  render(current); // draw at once, so there is no flicker

  // ask the server what is really true, and fix the navbar if the cache was wrong
  fetch("/api/auth/me")
    .then(function (response) {
      return response.json();
    })
    .then(function (data) {
      const user = data.loggedIn
        ? { name: data.user.name, role: data.user.role }
        : null;

      if (JSON.stringify(user) !== JSON.stringify(current)) {
        current = user;
        render(user);
      }

      try {
        if (user) sessionStorage.setItem(KEY, JSON.stringify(user));
        else sessionStorage.removeItem(KEY);
      } catch (err) {}
    })
    .catch(function () {
      // server not reachable: keep what is on the screen
    });
})();
