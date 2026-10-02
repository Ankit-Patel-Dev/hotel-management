// numbers for the admin dashboard cards
async function loadAdminStats() {
    try {
        const results = await Promise.all([
            fetch("/api/employees/stats"),
            fetch("/api/bookings/stats")
        ]);
        if (!results[0].ok || !results[1].ok) return; // guard.js redirects if not allowed

        const staff = await results[0].json();
        const bookings = await results[1].json();

        document.getElementById("stStaff").textContent = staff.active;
        document.getElementById("stPending").textContent = bookings.pending;
        document.getElementById("stInHouse").textContent = bookings.in_house;
        document.getElementById("stFree").textContent = bookings.rooms_free;
    } catch (err) {
        // leave the dashes
    }
}

loadAdminStats();