// numbers for the admin dashboard cards
async function loadStats(path, metrics) {
    const response = await fetch(path);
    const stats = await response.json();
    if (!response.ok) {
        throw new Error(stats.error || `Request failed (${response.status}).`);
    }

    const values = metrics.map(function (metric) {
        const value = stats[metric.field];
        const count = typeof value === "number" || (typeof value === "string" && value.trim() !== "")
            ? Number(value)
            : NaN;
        if (!Number.isSafeInteger(count) || count < 0) {
            throw new Error(`Invalid ${metric.label} count returned.`);
        }
        return { id: metric.id, count };
    });

    values.forEach(function (value) {
        document.getElementById(value.id).textContent = value.count;
    });
}

async function loadAdminStats() {
    const groups = [
        {
            path: "/api/employees/stats",
            label: "Active employees",
            metrics: [{ id: "stStaff", field: "active", label: "Active employees" }]
        },
        {
            path: "/api/bookings/stats",
            label: "Booking and room counts",
            metrics: [
                { id: "stPending", field: "pending", label: "Pending bookings" },
                { id: "stInHouse", field: "in_house", label: "Rooms occupied" },
                { id: "stFree", field: "rooms_free", label: "Rooms available" }
            ]
        }
    ];

    const results = await Promise.allSettled(
        groups.map(function (group) {
            return loadStats(group.path, group.metrics);
        })
    );
    const errors = results.reduce(function (messages, result, index) {
        if (result.status === "rejected") {
            const detail = result.reason instanceof Error ? result.reason.message : String(result.reason);
            messages.push(`${groups[index].label}: ${detail}`);
        }
        return messages;
    }, []);

    const errorMessage = document.getElementById("statsError");
    errorMessage.textContent = errors.length
        ? `Some dashboard metrics could not be loaded. ${errors.join(" ")}`
        : "";
    errorMessage.hidden = errors.length === 0;
}

loadAdminStats();
