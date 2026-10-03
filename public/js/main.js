// booking bar on the home page: a past date cannot be picked
(function () {
    const checkin = document.getElementById("checkin");
    const checkout = document.getElementById("checkout");

    if (!checkin || !checkout) return;

    const today = new Date().toISOString().split("T")[0];
    checkin.min = today;
    checkout.min = today;

    checkin.addEventListener("change", function () {
        checkout.min = checkin.value;
    });
})();