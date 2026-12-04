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

// date fields show custom wording until a date is chosen
// (exposed so pages that fill the dates from the URL can refresh it)
function refreshDatePlaceholders() {
    document.querySelectorAll(".date-wrap").forEach(function (wrap) {
        const input = wrap.querySelector("input");
        if (!input) return;
        wrap.classList.toggle("has-value", input.value !== "");
    });
}
window.refreshDatePlaceholders = refreshDatePlaceholders;

document.querySelectorAll(".date-wrap input").forEach(function (input) {
    input.addEventListener("change", refreshDatePlaceholders);
    input.addEventListener("blur", refreshDatePlaceholders);
});

// clicking anywhere in the box (placeholder, text or icon) opens the calendar
document.querySelectorAll(".date-wrap").forEach(function (wrap) {
    const input = wrap.querySelector("input");
    if (!input) return;

    wrap.addEventListener("click", function () {
        // Safari keeps its popup anchored to the last field that was opened,
        // so let go of the previous one before opening this field's calendar
        if (document.activeElement && document.activeElement !== input) {
            document.activeElement.blur();
        }

        input.focus();

        if (typeof input.showPicker !== "function") return;
        try {
            input.showPicker();
        } catch (err) {
            input.focus();
        }
    });
});

refreshDatePlaceholders();