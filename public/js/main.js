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