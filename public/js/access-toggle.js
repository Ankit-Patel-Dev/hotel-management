// In / Out switch for staff. Shows in the sidebar; each press saves one log row.
(function () {
    const box = document.createElement("div");
    box.className = "access-toggle";
    box.style.cssText = "margin:16px;padding:12px;border:1px solid #b9975b;border-radius:8px;" +
        "font-size:14px;color:inherit;background:rgba(185,151,91,.08)";

    const label = document.createElement("div");
    label.style.cssText = "font-weight:600;margin-bottom:4px";

    const since = document.createElement("div");
    since.style.cssText = "font-size:12px;opacity:.8;margin-bottom:8px";

    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("role", "switch");
    button.style.cssText = "width:100%;padding:8px;border:0;border-radius:20px;cursor:pointer;" +
        "font-weight:600;color:#fff";

    box.appendChild(label);
    box.appendChild(since);
    box.appendChild(button);

    function show(state, when) {
        const inside = state === "In";
        label.textContent = inside ? "You are IN the hotel" : "You are OUT of the hotel";
        since.textContent = when ? "Since " + when : "No entry yet";
        button.textContent = inside ? "Swipe OUT" : "Swipe IN";
        button.setAttribute("aria-checked", inside ? "true" : "false");
        button.style.background = inside ? "#2e7d32" : "#8a8a8a";
    }

    async function load() {
        const response = await fetch("/api/access/me");
        if (!response.ok) return false;        // not a staff page or not logged in
        const data = await response.json();
        show(data.state, data.since);
        return true;
    }

    button.addEventListener("click", async function () {
        button.disabled = true;
        try {
            const response = await fetch("/api/access/me/toggle", { method: "POST" });
            const data = await response.json();
            if (!response.ok) {
                alert(data.error || "Could not save your entry.");
            } else {
                await load();
            }
        } catch (err) {
            alert("Could not reach the server.");
        }
        button.disabled = false;
    });

    // put the box in the sidebar (it may be drawn a moment after this script runs)
    function place() {
        const sidebar = document.querySelector("#sidebar, .sidebar, aside");
        if (sidebar) {
            sidebar.appendChild(box);
            return true;
        }
        return false;
    }

    async function start() {
        let ok = false;
        try {
            ok = await load();
        } catch (err) {
            ok = false;
        }
        if (!ok) return;

        let tries = 0;
        const timer = setInterval(function () {
            tries++;
            if (place()) {
                clearInterval(timer);
            } else if (tries >= 15) {
                // no sidebar found: float at the bottom left instead
                clearInterval(timer);
                box.style.cssText += ";position:fixed;left:0;bottom:0;width:220px;" +
                    "background:#fff;color:#222;z-index:50";
                document.body.appendChild(box);
            }
        }, 200);
    }

    start();
})();
