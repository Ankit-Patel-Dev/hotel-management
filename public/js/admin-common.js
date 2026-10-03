// send JSON to the server with fetch()
async function sendJson(url, method, data) {
    const response = await fetch(url, {
        method: method,
        headers: { "Content-Type": "application/json" },
        body: data ? JSON.stringify(data) : undefined
    });
    const body = await response.json().catch(function () { return {}; });
    return { ok: response.ok, body: body };
}

// shows a message above a form
function showMsg(boxId, text, type) {
    const box = document.getElementById(boxId);
    box.className = "form-message " + type;
    box.textContent = text;
}

// role of the logged-in user
async function currentRole() {
    try {
        const me = await (await fetch("/api/auth/me")).json();
        return me.user ? me.user.role : "";
    } catch (err) {
        return "";
    }
}