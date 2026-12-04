const rows = document.getElementById("empRows");
const panel = document.getElementById("empPanel");
const message = document.getElementById("empMessage");

const nameInput = document.getElementById("empName");
const designation = document.getElementById("empDesignation");
const department = document.getElementById("empDepartment");
const phone = document.getElementById("empPhone");
const email = document.getElementById("empEmail");
const joining = document.getElementById("empJoining");
const salary = document.getElementById("empSalary");
const username = document.getElementById("empUsername");
const password = document.getElementById("empPassword");

let employees = [];
let filter = "all";
let editingId = null;
let myRole = "";
let movement = {}; // employee_id -> "In" or "Out" (from the access log)

const loginRoles = ["Manager", "Receptionist"];
const departments = {
  Manager: "Management",
  Receptionist: "Front Desk",
  Waiter: "Food & Beverage",
  Cleaner: "Housekeeping",
  "Security Guard": "Security",
};

function canEdit(emp) {
  // only an admin can change a Manager
  return emp.designation !== "Manager" || myRole === "admin";
}

function rowHtml(e) {
  let actions = "-";

  if (canEdit(e)) {
    actions =
      '<button class="btn btn-outline-dark btn-sm" data-edit="' +
      e.employee_id +
      '">Edit</button>';
    actions +=
      e.status === "Active"
        ? '<button class="btn btn-danger btn-sm" data-terminate="' +
          e.employee_id +
          '">Terminate</button>'
        : '<button class="btn btn-gold btn-sm" data-reactivate="' +
          e.employee_id +
          '">Reactivate</button>';
  } else {
    actions = "<small>Admin only</small>";
  }

  // In / Out for active employees (a manager cannot mark a Manager, like editing)
  let moveCell = "-";
  if (e.status === "Active" && canEdit(e)) {
    const inside = movement[e.employee_id] === "In";
    moveCell =
      '<span class="badge badge-' +
      (inside ? "in" : "out") +
      '">' +
      (inside ? "In" : "Out") +
      "</span> " +
      '<button class="btn ' +
      (inside ? "btn-danger" : "btn-gold") +
      ' btn-sm" data-move="' +
      e.employee_id +
      '" data-dir="' +
      (inside ? "Out" : "In") +
      '">' +
      (inside ? "Mark OUT" : "Mark IN") +
      "</button>";
  }

  const login = Number(e.login_required)
    ? "<br><small>Login: " + escapeHtml(e.username) + "</small>"
    : "";

  return (
    "<tr>" +
    "<td>" +
    e.employee_id +
    "</td>" +
    "<td>" +
    escapeHtml(e.name) +
    "<br><small>" +
    escapeHtml(e.email || e.phone || "") +
    "</small></td>" +
    "<td>" +
    escapeHtml(e.designation) +
    login +
    "</td>" +
    "<td>" +
    escapeHtml(e.department || "-") +
    "</td>" +
    "<td>" +
    (e.joining_date || "-") +
    "</td>" +
    "<td>" +
    (e.salary === null ? "-" : rupees(e.salary)) +
    "</td>" +
    '<td><span class="badge badge-' +
    e.status.toLowerCase() +
    '">' +
    e.status +
    "</span></td>" +
    '<td class="move-cell">' +
    moveCell +
    "</td>" +
    "<td>" +
    actions +
    "</td>" +
    "</tr>"
  );
}

function showRows() {
  const list =
    filter === "all"
      ? employees
      : employees.filter(function (e) {
          return e.status === filter;
        });

  rows.innerHTML =
    list.length === 0
      ? '<tr><td colspan="9" class="empty">No employees found.</td></tr>'
      : list.map(rowHtml).join("");
}

async function loadEmployees() {
  try {
    const response = await fetch("/api/employees");
    if (!response.ok) return; // guard.js redirects if not allowed
    employees = await response.json();

    // who is In or Out right now (the page still works if this fails)
    movement = {};
    try {
      const mv = await fetch("/api/access/employees");
      if (mv.ok) {
        (await mv.json()).forEach(function (m) {
          movement[m.employee_id] = m.state;
        });
      }
    } catch (err) {
      movement = {};
    }

    showRows();
  } catch (err) {
    rows.innerHTML =
      '<tr><td colspan="9" class="empty">Could not load employees.</td></tr>';
  }
}

// login fields only for Manager and Receptionist
function updateLoginFields() {
  const needsLogin = loginRoles.includes(designation.value);
  document.querySelectorAll(".login-field").forEach(function (el) {
    el.style.display = needsLogin ? "flex" : "none";
  });
}

function showMessage(text, type) {
  message.className = "form-message " + type;
  message.textContent = text;
}

function openForm(emp) {
  editingId = emp ? emp.employee_id : null;
  message.className = "form-message";
  message.textContent = "";

  document.getElementById("formTitle").textContent = emp
    ? "Edit Employee"
    : "Add Employee";
  nameInput.value = emp ? emp.name : "";
  designation.value = emp ? emp.designation : "Receptionist";
  department.value = emp
    ? emp.department || ""
    : departments[designation.value];
  phone.value = emp ? emp.phone || "" : "";
  email.value = emp ? emp.email || "" : "";
  joining.value = emp ? emp.joining_date || "" : "";
  salary.value = emp && emp.salary !== null ? emp.salary : "";
  username.value = emp ? emp.username || "" : "";
  password.value = "";
  password.type = "password";
  document.getElementById("passToggle").textContent = "Show";

  // designation and username cannot change after the employee is created
  designation.disabled = !!emp;
  username.disabled = !!emp;
  document.getElementById("passwordLabel").textContent = emp
    ? "New Password (leave blank to keep)"
    : "Password";

  // a manager cannot create another Manager
  Array.from(designation.options).forEach(function (o) {
    o.disabled = o.value === "Manager" && myRole !== "admin";
  });

  updateLoginFields();
  panel.style.display = "block";
  panel.scrollIntoView({ behavior: "smooth" });
}

function closeForm() {
  panel.style.display = "none";
}

async function sendJson(url, method, data) {
  const response = await fetch(url, {
    method: method,
    headers: { "Content-Type": "application/json" },
    body: data ? JSON.stringify(data) : undefined,
  });
  const body = await response.json().catch(function () {
    return {};
  });
  return { ok: response.ok, body: body };
}

async function saveEmployee() {
  const data = {
    name: nameInput.value,
    designation: designation.value,
    department: department.value,
    phone: phone.value,
    email: email.value,
    joining_date: joining.value,
    salary: salary.value,
  };

  let result;
  const button = document.getElementById("empSave");
  button.disabled = true;

  try {
    if (editingId) {
      data.new_password = password.value;
      result = await sendJson("/api/employees/" + editingId, "PUT", data);
    } else {
      data.username = username.value;
      data.password = password.value;
      result = await sendJson("/api/employees", "POST", data);
    }

    if (result.ok) {
      closeForm();
      alert(result.body.message);
      loadEmployees();
    } else {
      showMessage(result.body.error || "Could not save.", "error-box");
    }
  } catch (err) {
    showMessage("Could not reach the server.", "error-box");
  }
  button.disabled = false;
}

async function changeStatus(id, action, question) {
  if (!confirm(question)) return;
  try {
    const result = await sendJson("/api/employees/" + id + "/" + action, "PUT");
    alert(result.body.message || result.body.error);
  } catch (err) {
    alert("Could not reach the server.");
  }
  loadEmployees();
}

// mark an employee In or Out (stand-in for a card or fingerprint scan)
async function markMovement(id, direction) {
  try {
    const result = await sendJson("/api/access/employee", "POST", {
      employee_id: Number(id),
      direction: direction,
    });
    if (!result.ok) alert(result.body.error || "Could not save.");
  } catch (err) {
    alert("Could not reach the server.");
  }
  loadEmployees();
}

async function init() {
  try {
    const me = await (await fetch("/api/auth/me")).json();
    myRole = me.user ? me.user.role : "";
  } catch (err) {
    myRole = "";
  }

  document.getElementById("addBtn").addEventListener("click", function () {
    openForm(null);
  });
  document.getElementById("empCancel").addEventListener("click", closeForm);
  document.getElementById("empSave").addEventListener("click", saveEmployee);

  // changing the designation fills the department and shows or hides login fields
  designation.addEventListener("change", function () {
    department.value = departments[designation.value];
    updateLoginFields();
  });

  document.getElementById("passToggle").addEventListener("click", function () {
    const hidden = password.type === "password";
    password.type = hidden ? "text" : "password";
    this.textContent = hidden ? "Hide" : "Show";
  });

  // one click handler for the buttons in the table
  rows.addEventListener("click", function (e) {
    const edit = e.target.closest("button[data-edit]");
    const stop = e.target.closest("button[data-terminate]");
    const back = e.target.closest("button[data-reactivate]");
    const move = e.target.closest("button[data-move]");

    if (edit) {
      const emp = employees.find(function (x) {
        return String(x.employee_id) === edit.dataset.edit;
      });
      openForm(emp);
    }
    if (stop) {
      changeStatus(
        stop.dataset.terminate,
        "terminate",
        "Terminate this employee? They will not be able to login.",
      );
    }
    if (back) {
      changeStatus(
        back.dataset.reactivate,
        "reactivate",
        "Reactivate this employee?",
      );
    }
    if (move) {
      markMovement(move.dataset.move, move.dataset.dir);
    }
  });

  // filter tabs
  document.getElementById("tabs").addEventListener("click", function (e) {
    const tab = e.target.closest(".tab");
    if (!tab) return;
    document.querySelectorAll("#tabs .tab").forEach(function (t) {
      t.classList.remove("active");
    });
    tab.classList.add("active");
    filter = tab.dataset.filter;
    showRows();
  });

  loadEmployees();
}

init();
