// Reports page, top bar only: the Guest and Staff Movement card has its own
// buttons in report-movement.js, so it is deliberately not in CARDS here.
//
// Select -> "Select all" (tick boxes appear) -> "Deselect all" (all ticked)
//        -> back to "Select" (ticks cleared and boxes hidden again)
(function () {
  const CARDS = ".stat, .report-grid > .panel";

  const selectBtn = document.getElementById("selectAllBtn");
  const printBtn = document.getElementById("printSelectedBtn");
  const main = document.querySelector(".dash-main");
  if (!selectBtn || !printBtn || !main) return;

  // idle: boxes hidden | shown: boxes visible, some ticked | all: all ticked
  let phase = "idle";

  function cards() {
    return Array.from(document.querySelectorAll(CARDS));
  }

  function chosen() {
    return cards().filter(function (c) {
      return c.classList.contains("selected");
    });
  }

  function setChecked(card, on) {
    card.classList.toggle("selected", on);
    const box = card.querySelector(":scope > .pick input");
    if (box) box.checked = on;
  }

  function label() {
    if (phase === "idle") return "Select";
    if (phase === "all") return "Deselect all";
    return "Select all";
  }

  function refresh() {
    const all = cards();
    const picked = chosen().length;

    // keep the two states honest when a card is ticked by hand
    if (phase === "shown" && all.length > 0 && picked === all.length) phase = "all";
    if (phase === "all" && picked < all.length) phase = "shown";

    if (selectBtn.textContent !== label()) selectBtn.textContent = label();

    const printText = "Print selected (" + picked + ")";
    if (printBtn.textContent !== printText) printBtn.textContent = printText;
    printBtn.disabled = picked === 0;

    // the tick boxes only exist while the group is being chosen
    document.body.classList.toggle("picking", phase !== "idle");
  }

  // give each card its tick box (once); the CSS hides it until Select is
  // pressed. Only refresh when a box was actually created: refresh() writes
  // into the page, and refreshing on every observer tick would loop forever.
  function addBoxes() {
    let added = 0;

    cards().forEach(function (card) {
      if (card.querySelector(":scope > .pick")) return;

      added++;
      card.classList.add("selectable");

      const lbl = document.createElement("label");
      lbl.className = "pick no-print";
      lbl.title = "Select this card for printing";

      const box = document.createElement("input");
      box.type = "checkbox";
      box.setAttribute("aria-label", "Select this card for printing");
      box.addEventListener("change", function () {
        card.classList.toggle("selected", box.checked);
        refresh();
      });

      lbl.appendChild(box);
      card.insertBefore(lbl, card.firstChild);
    });

    if (added > 0) refresh();
  }

  selectBtn.addEventListener("click", function () {
    const all = cards();

    if (phase === "idle") {
      phase = "shown";
      all.forEach(function (c) { setChecked(c, false); });
    } else if (phase === "shown") {
      phase = "all";
      all.forEach(function (c) { setChecked(c, true); });
    } else {
      phase = "idle";
      all.forEach(function (c) { setChecked(c, false); });
    }
    refresh();
  });

  // reports.js calls this when the date range changes
  window.resetReportSelection = function () {
    phase = "idle";
    cards().forEach(function (c) { setChecked(c, false); });
    refresh();
  };

  printBtn.addEventListener("click", function () {
    if (chosen().length === 0) return;

    const stamp = document.getElementById("printStamp");
    if (stamp) {
      const notes = [];
      if (typeof window.reportRangeNote === "function") {
        notes.push(window.reportRangeNote());
      }
      stamp.textContent =
        "Printed on " +
        new Date().toLocaleString("en-IN") +
        (notes.length ? " | " + notes.join(" | ") : "");
    }

    document.body.classList.add("printing-selected");
    window.print();
  });

  window.addEventListener("afterprint", function () {
    document.body.classList.remove("printing-selected");
    document.body.classList.remove("printing-move");
  });

  // cards are drawn after the page loads, so watch for new ones
  new MutationObserver(addBoxes).observe(main, {
    childList: true,
    subtree: true,
  });
  addBoxes();
})();
