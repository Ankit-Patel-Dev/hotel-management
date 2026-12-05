const rows = document.getElementById("empRows");
const panel = document.getElementById("empPanel");
const message = document.getElementById("empMessage");

const nameInput = document.getElementById("empName");
const designation = document.getElementById("empDesignation");
const department = document.getElementById("empDepartment");
const shiftSelect = document.getElementById("empShift");
const phone = document.getElementById("empPhone");
const email = document.getElementById("empEmail");
const joining = document.getElementById("empJoining");
const salary = document.getElementById("empSalary");
const username = document.getElementById("empUsername");
const password = document.getElementById("empPassword");

let employees = [];
let shifts = [];
let filter = "all";
let desigFilter = "all";
let editingId = null;
let myRole = "";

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

function rowHtml(e, index) {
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

  const login = Number(e.login_required)
    ? "<br><small>Login: " + escapeHtml(e.username) + "</small>"
    : "";

  return (
    "<tr>" +
    "<td>" +
    (index + 1) +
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
    escapeHtml(e.shift_name || "-") +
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
    "<td>" +
    actions +
    "</td>" +
    "</tr>"
  );
}

function showRows() {
  // status tab and designation dropdown work together
  const list = employees.filter(function (e) {
    const statusOk = filter === "all" || e.status === filter;
    const desigOk = desigFilter === "all" || e.designation === desigFilter;
    return statusOk && desigOk;
  });

  rows.innerHTML =
    list.length === 0
      ? '<tr><td colspan="9" class="empty">No employees found.</td></tr>'
      : list.map(rowHtml).join("");
}

async function loadShifts() {
  try {
    const response = await fetch("/api/attendance/shifts");
    if (!response.ok) return;
    shifts = await response.json();
    shiftSelect.innerHTML = shifts
      .map(function (s) {
        return (
          '<option value="' +
          s.shift_id +
          '">' +
          escapeHtml(
            s.shift_name + " (" + s.start_time + " - " + s.end_time + ")",
          ) +
          "</option>"
        );
      })
      .join("");
  } catch (err) {
    shiftSelect.innerHTML = "";
  }
}

async function loadEmployees() {
  try {
    const response = await fetch("/api/employees");
    if (!response.ok) return; // guard.js redirects if not allowed
    employees = await response.json();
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
  const morning = shifts.find(function (s) {
    return s.shift_name === "Morning";
  });
  const defaultShiftId = morning
    ? morning.shift_id
    : shifts[0]
      ? shifts[0].shift_id
      : "";
  shiftSelect.value =
    emp && emp.shift_id ? String(emp.shift_id) : String(defaultShiftId);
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
    shift_id: shiftSelect.value,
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
  await loadShifts();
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

  // designation dropdown
  document.getElementById("desigFilter").addEventListener("change", function () {
    desigFilter = this.value;
    showRows();
  });

  await loadShifts();
  loadEmployees();
}

init();
