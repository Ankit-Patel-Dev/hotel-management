// In / Out switch in the staff sidebar. Every press saves one row in access_log.
// (Testing stand-in: a card or fingerprint scanner would call the same route.)
(async function () {
    const aside = document.querySelector(".sidebar");
    if (!aside) return;

    // am I In or Out right now? (a 401 or 403 means this is not a staff page)
    let current;
    try {
        const response = await fetch("/api/access/me");
        if (!response.ok) return;
        current = await response.json();
    } catch (err) {
        return;
    }

    const box = document.createElement("div");
    box.className = "access-toggle";
    box.innerHTML =
        '<p class="at-state"></p>' +
        '<p class="at-since"></p>' +
        '<button type="button" class="at-btn" role="switch"></button>';

    const stateText = box.querySelector(".at-state");
    const sinceText = box.querySelector(".at-since");
    const button = box.querySelector(".at-btn");

    function show(data) {
        const inside = data.state === "In";
        stateText.textContent = inside ? "You are IN the hotel" : "You are OUT of the hotel";
        sinceText.textContent = data.since ? "Since " + data.since : "No entry yet";
        button.textContent = inside ? "Swipe OUT" : "Swipe IN";
        button.setAttribute("aria-checked", inside ? "true" : "false");
        button.classList.toggle("on", inside);
    }

    button.addEventListener("click", async function () {
        button.disabled = true;
        try {
            const response = await fetch("/api/access/me/toggle", { method: "POST" });
            const data = await response.json();
            if (!response.ok) {
                alert(data.error || "Could not save your entry.");
            } else {
                const fresh = await fetch("/api/access/me");
                if (fresh.ok) show(await fresh.json());
            }
        } catch (err) {
            alert("Could not reach the server.");
        }
        button.disabled = false;
    });

    show(current);

    // sits just above the Logout area
    const foot = aside.querySelector(".side-foot");
    if (foot) {
        aside.insertBefore(box, foot);
    } else {
        aside.appendChild(box);
    }
})();
