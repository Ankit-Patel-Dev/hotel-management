// Guest and Staff Movement card on the Reports page.
// One table row per In or Out, paged 50 at a time, with its own
// Select / Select all / Deselect all and Print selected buttons
// (independent of the top Select bar, which lives in print-select.js).
const moveList = document.getElementById("moveList");
const moveCount = document.getElementById("moveCount");
const moveError = document.getElementById("moveError");
const moveSearch = document.getElementById("moveSearch");
const moveType = document.getElementById("moveType");
const moveFrom = document.getElementById("moveFrom");
const moveTo = document.getElementById("moveTo");
const movePanel = document.getElementById("movePanel");
const moveSelectBtn = document.getElementById("moveSelectBtn");
const movePrintBtn = document.getElementById("movePrintBtn");
const movePager = document.getElementById("movePager");
const movePrev = document.getElementById("movePrev");
const moveNext = document.getElementById("moveNext");
const moveSpin = document.getElementById("moveSpin");

const PAGE_SIZE = 50;

let page = 1; // 1-based
let total = 0;
let rows = []; // rows currently on screen
let allLoaded = false; // true once Select all pulled every filtered row
let phase = "idle"; // idle | shown | all
const selected = new Set(); // log_id values, kept across pages

// ---------- defaults: same one year as the top filter, but never synced ----------
function pad2(n) {
  return String(n).padStart(2, "0");
}

function defaultMoveRange() {
  const now = new Date();
  const from = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
  const fromText =
    from.getFullYear() +
    "-" +
    pad2(from.getMonth() + 1) +
    "-" +
    pad2(from.getDate()) +
    "T00:00";
  const toText =
    now.getFullYear() +
    "-" +
    pad2(now.getMonth() + 1) +
    "-" +
    pad2(now.getDate()) +
    "T23:59";
  return { from: fromText, to: toText };
}

moveFrom.value = defaultMoveRange().from;
moveTo.value = defaultMoveRange().to;

// ---------- fetching ----------
function filterParams() {
  const params = new URLSearchParams();
  params.set("type", moveType.value);
  if (moveSearch.value.trim()) params.set("q", moveSearch.value.trim());
  if (moveFrom.value) params.set("from", moveFrom.value);
  if (moveTo.value) params.set("to", moveTo.value);
  return params;
}

async function fetchRows(limit, offset) {
  const params = filterParams();
  params.set("limit", limit);
  params.set("offset", offset);

  const response = await fetch("/api/access/report?" + params.toString());
  if (!response.ok) throw new Error("status " + response.status);
  return response.json();
}

function showError(message) {
  moveError.textContent = message;
  moveError.hidden = false;
}

function showSpin(on) {
  moveSpin.hidden = !on;
  moveSelectBtn.disabled = on;
}

async function loadMovements() {
  try {
    const data = await fetchRows(PAGE_SIZE, (page - 1) * PAGE_SIZE);
    rows = data.rows;
    total = data.total;
    allLoaded = false;
    moveError.hidden = true;
    render();
  } catch (err) {
    showError(
      "Could not load the movement report. Check the server terminal."
    );
  }
}

// pull every row that matches the current filter (used by Select all / Print)
async function loadAll() {
  showSpin(true);
  try {
    const data = await fetchRows("all", 0);
    rows = data.rows;
    total = data.total;
    allLoaded = true;
    moveError.hidden = true;
    render();
    return true;
  } catch (err) {
    showError("Could not load all rows. Check the server terminal.");
    return false;
  } finally {
    showSpin(false);
  }
}

// ---------- drawing ----------
const HEAD =
  "<thead><tr>" +
  '<th class="row-pick"><span class="visually-hidden">Print</span></th>' +
  "<th>Date</th><th>Time</th><th>In / Out</th><th>Type</th><th>Name</th>" +
  "<th>Room</th><th>Booking</th><th>Stay (check-in &rarr; check-out)</th>" +
  "<th>Recorded by</th><th>Entry #</th>" +
  "</tr></thead>";

function moveRow(m) {
  const inside = m.direction === "In";
  const guest = m.person_type === "Guest";
  const ticked = selected.has(m.log_id);

  let who = escapeHtml(m.person_type);
  if (m.designation) who += "<br><small>" + escapeHtml(m.designation) + "</small>";

  return (
    "<tr" +
    (ticked ? ' class="selected"' : "") +
    ">" +
    '<td class="row-pick"><input type="checkbox" class="row-box" data-id="' +
    Number(m.log_id) +
    '"' +
    (ticked ? " checked" : "") +
    ' aria-label="Print this movement" /></td>' +
    "<td>" + escapeHtml(m.date_text) + "</td>" +
    "<td>" + escapeHtml(m.time_text) + "</td>" +
    '<td><span class="badge badge-' + (inside ? "in" : "out") + '">' +
    (inside ? "IN" : "OUT") +
    "</span></td>" +
    "<td>" + who + "</td>" +
    "<td>" + escapeHtml(m.person_name || "Unknown") + "</td>" +
    "<td>" + (guest ? escapeHtml(m.room_number || "-") : "&ndash;") + "</td>" +
    "<td>" + (guest && m.booking_id ? "#" + Number(m.booking_id) : "&ndash;") + "</td>" +
    "<td>" +
    (guest
      ? escapeHtml(m.check_in || "-") + " &rarr; " + escapeHtml(m.check_out || "-")
      : "&ndash;") +
    "</td>" +
    "<td>" + escapeHtml(m.recorded_by) + "</td>" +
    "<td>" + Number(m.log_id) + "</td>" +
    "</tr>"
  );
}

function pagerText() {
  if (total === 0) return "0 rows";
  if (allLoaded) return "1–" + total;
  const start = (page - 1) * PAGE_SIZE + 1;
  const end = Math.min(page * PAGE_SIZE, total);
  return start + "–" + end;
}

function buttonLabel() {
  if (phase === "idle") return "Select";
  if (phase === "all") return "Deselect all";
  return "Select all";
}

function refreshButtons() {
  if (moveSelectBtn.textContent !== buttonLabel()) {
    moveSelectBtn.textContent = buttonLabel();
  }
  movePrintBtn.textContent = "Print selected (" + selected.size + ")";
  movePrintBtn.disabled = selected.size === 0;

  // the row tick boxes only exist while this group is being chosen
  movePanel.classList.toggle("picking", phase !== "idle");

  movePager.textContent = pagerText();
  movePrev.disabled = allLoaded || page <= 1;
  moveNext.disabled = allLoaded || page * PAGE_SIZE >= total;
}

function render() {
  if (rows.length === 0) {
    moveList.innerHTML =
      '<table class="move-table">' +
      HEAD +
      '<tbody><tr><td colspan="11" class="empty">No movements match these filters.</td></tr></tbody></table>';
  } else {
    moveList.innerHTML =
      '<table class="move-table">' +
      HEAD +
      "<tbody>" +
      rows.map(moveRow).join("") +
      "</tbody></table>";
  }

  moveCount.textContent =
    total === 0
      ? "No movements match these filters."
      : "Showing " +
        pagerText() +
        " of " +
        total +
        " movement(s)" +
        (allLoaded ? " (all loaded)" : "") +
        ".";

  refreshButtons();
}

// ---------- selection: Select -> Select all -> Deselect all -> Select ----------
function tickAll(on) {
  rows.forEach(function (m) {
    if (on) selected.add(m.log_id);
    else selected.delete(m.log_id);
  });
}

function syncPhase() {
  // compare against the rows on screen only: ticks kept from an earlier
  // page must not make this page look fully selected
  let ticked = 0;
  rows.forEach(function (m) {
    if (selected.has(m.log_id)) ticked++;
  });

  if (phase === "shown" && rows.length > 0 && ticked === rows.length) {
    phase = "all";
  } else if (phase === "all" && ticked < rows.length) {
    phase = "shown";
  }
}

moveSelectBtn.addEventListener("click", async function () {
  if (phase === "idle") {
    phase = "shown";
    refreshButtons();
    render();
    return;
  }

  if (phase === "shown") {
    // Select all: everything the filter allows, loading it all if needed
    if (!allLoaded) {
      const ok = await loadAll();
      if (!ok) return;
    }
    phase = "all";
    tickAll(true);
    render();
    return;
  }

  // Deselect all: clear the ticks and hide the boxes again
  phase = "idle";
  selected.clear();
  render();
});

// one tick box per row (delegated: the table is rebuilt on every load)
moveList.addEventListener("change", function (event) {
  const box = event.target.closest(".row-box");
  if (!box) return;

  const id = Number(box.dataset.id);
  if (box.checked) selected.add(id);
  else selected.delete(id);

  const tr = box.closest("tr");
  if (tr) tr.classList.toggle("selected", box.checked);

  syncPhase();
  refreshButtons();
});

// ---------- paging ----------
movePrev.addEventListener("click", function () {
  if (page <= 1) return;
  page -= 1;
  loadMovements();
});

moveNext.addEventListener("click", function () {
  if (page * PAGE_SIZE >= total) return;
  page += 1;
  loadMovements();
});

// ---------- print: only this table, only the ticked rows ----------
movePrintBtn.addEventListener("click", async function () {
  if (selected.size === 0) return;

  // rows ticked on an earlier page are not in the DOM, so fetch them first
  if (!allLoaded) {
    const ok = await loadAll();
    if (!ok) return;
  }

  const stamp = document.getElementById("printStamp");
  if (stamp) {
    stamp.textContent =
      "Printed on " +
      new Date().toLocaleString("en-IN") +
      " | " +
      filterWords();
  }

  document.body.classList.add("printing-move");
  window.print();
});

// ---------- filters (each change starts this group over) ----------
function filterWords() {
  const parts = [];
  if (moveType.value === "guest") parts.push("guests only");
  if (moveType.value === "staff") parts.push("staff only");
  if (moveSearch.value.trim())
    parts.push('search "' + moveSearch.value.trim() + '"');
  if (moveFrom.value) parts.push("from " + moveFrom.value.replace("T", " "));
  if (moveTo.value) parts.push("to " + moveTo.value.replace("T", " "));
  return parts.length
    ? "Movement filters: " + parts.join(", ")
    : "Movement filters: none";
}
window.reportFilterNote = filterWords;

function resetGroup() {
  phase = "idle";
  selected.clear();
  page = 1;
  allLoaded = false;
}

function onFilterChange() {
  resetGroup();
  loadMovements();
}

let moveTimer = null;
moveSearch.addEventListener("input", function () {
  clearTimeout(moveTimer);
  moveTimer = setTimeout(onFilterChange, 300);
});
moveType.addEventListener("change", onFilterChange);
moveFrom.addEventListener("change", onFilterChange);
moveTo.addEventListener("change", onFilterChange);
document.getElementById("moveApply").addEventListener("click", onFilterChange);

document.getElementById("moveClear").addEventListener("click", function () {
  moveSearch.value = "";
  moveType.value = "all";
  const range = defaultMoveRange();
  moveFrom.value = range.from;
  moveTo.value = range.to;
  onFilterChange();
});

loadMovements();
