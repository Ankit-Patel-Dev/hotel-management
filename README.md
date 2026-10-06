# 🏨 Hotel Management System

A college mini-project developed by **Team Innova** at **IERT, Prayagraj**.

## Tech Stack

- Frontend: HTML, CSS, JavaScript
- Backend: Node.js + Express.js
- Database: MySQL
- Version Control: Git + GitHub

## Repository

GitHub repository:

https://github.com/Ankit-Patel-Dev/hotel-management.git

> This is a private repository. Team members must be added as collaborators before they can clone and work on it.

---

# 🚀 Complete Setup Guide

Follow these steps when setting up the project on a new Windows or Mac computer.

## 1. Install Git

### Windows

Download Git for Windows:

https://git-scm.com/install/windows

After installation, open for  Command Prompt, PowerShell, Git Bash, or the VS Code terminal and check:

```bash
git --version
```

### macOS

Download Git:

https://git-scm.com/install/

If Homebrew is installed:

```bash
brew install git
```

Check:

```bash
git --version
```

---

# 2. Install Node.js

This project requires Node.js and npm.

Download the **LTS version**:

https://nodejs.org/

After installation:

```bash
node -v
npm -v
```

Both commands should show a version number.

> You do not need to install Node.js using npm. Install Node.js from the official Node.js website.

---

# 3. Install Visual Studio Code

Download:

https://code.visualstudio.com/

Install VS Code normally.

Recommended extensions:

- Prettier
- JavaScript and TypeScript support
- MySQL
- GitLens (optional)

---

# 4. Get GitHub Repository Access

Every team member must:

1. Have a GitHub account.
2. Send their GitHub username to the Team Leader.
3. Be added as a collaborator to the private repository.
4. Accept the GitHub invitation.

Without repository permission, a private repository cannot be cloned.

---

# 5. Authenticate GitHub

The project uses the HTTPS GitHub URL.

When Git needs authentication, GitHub/Git Credential Manager may open a browser for login and authorization.

Complete the GitHub login.

GitHub recommends Git Credential Manager for HTTPS authentication.

Official guide:

https://docs.github.com/en/get-started/git-basics/caching-your-github-credentials-in-git

> GitHub does not use your normal GitHub account password for Git HTTPS authentication. Follow the browser/Git Credential Manager authentication flow when prompted.

---

# 6. Create/Open a Project Folder

Create a folder such as:

```text
Documents/
└── Projects/
```

Open the folder in VS Code.

Then open:

```text
Terminal → New Terminal
```

---

# 7. Clone the Repository

Run:

```bash
git clone https://github.com/Ankit-Patel-Dev/hotel-management.git
```

Then:

```bash
cd hotel-management
```

Check:

```bash
git status
```

---

# 8. Open the Project in VS Code

Inside the project folder:

```bash
code .
```

If `code .` does not work:

```text
VS Code → File → Open Folder → hotel-management
```

---

# 9. Install Project Dependencies

Make sure the terminal is inside the `hotel-management` folder.

Run:

```bash
npm install
```

This reads `package.json` and installs the required packages.

Current main dependencies include:

- express
- mysql2
- bcrypt
- express-session
- dotenv

A `node_modules` folder will be created.

> Do not push `node_modules` to GitHub. It is ignored by `.gitignore`.

---

# 10. Install and Start MySQL

The project uses MySQL.

Download MySQL Community Server:

https://dev.mysql.com/downloads/mysql/

## Windows

Install MySQL using the official MySQL installer/configurator.

Remember the MySQL `root` password created during installation.

Make sure the MySQL service is running before starting Node.js.

## macOS

Install MySQL Community Server using the official installer.

If MySQL is installed at the standard location, it can be started with:

```bash
sudo /usr/local/mysql/support-files/mysql.server start
```

To stop it:

```bash
sudo /usr/local/mysql/support-files/mysql.server stop
```

> Your MySQL installation path may be different. You can also use the MySQL service controls provided by the installer.

---

# 11. Create the Database

The repository contains:

```text
database/hotel.sql
```

This file contains the SQL database setup.

### Using MySQL Workbench

1. Start MySQL.
2. Open MySQL Workbench.
3. Connect to your local MySQL server.
4. Open:

```text
database/hotel.sql
```

5. Execute the SQL script.

The database should be:

```text
hotel_management
```

Check it:

```sql
USE hotel_management;
SHOW TABLES;
```

The current main tables are:

```text
admins
employees
customers
room_types
rooms
bookings
payments
services
service_usage
```

Test the rooms:

```sql
SELECT * FROM rooms;
```

---

# 12. Create Your Local `.env`

Every developer should create their own `.env`.

Create it in the project root:

```text
hotel-management/
├── .env
├── server.js
├── package.json
└── ...
```

Use:

```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=YOUR_MYSQL_ROOT_PASSWORD
DB_NAME=hotel_management
PORT=3000
SESSION_SECRET=YOUR_LOCAL_SESSION_SECRET
```

Example:

```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=abc123
DB_NAME=hotel_management
PORT=3000
SESSION_SECRET=innova_hotel_secret_2026
```

### Important

Never commit `.env`.

Never put:

- MySQL passwords
- API keys
- session secrets
- personal credentials

into GitHub.

`.gitignore` should contain:

```gitignore
node_modules/
.env
.DS_Store
```

---

# 13. Start MySQL

Before starting the Node.js application, make sure MySQL is running.

The order is:

```text
MySQL
  ↓
Node.js / Express
  ↓
Browser
```

---

# 14. Start the Node.js Server

Inside the project:

```bash
node server.js
```

Expected output:

```text
Server running at http://localhost:3000
```

Keep this terminal open.

Stop the server with:

```text
Ctrl + C
```

---

# 15. Open the Website

Open:

```text
http://localhost:3000
```

Test the database connection:

```text
http://localhost:3000/api/test
```

Expected response:

```json
{
  "message": "Database connected",
  "rooms": 6
}
```

Test the rooms API:

```text
http://localhost:3000/api/rooms
```

---

# 🌿 Git Collaboration Workflow

## Important Rule

Do not directly work on `main` unless the Team Leader asks you to.

Each task should normally have its own branch.

Example:

```text
main
├── feature/rooms-page
├── feature/login
├── feature/booking
├── feature/payment
└── feature/admin-dashboard
```

---

# 16. Before Starting a New Task

Always get the latest `main`:

```bash
git switch main
git pull origin main
```

Create your feature branch:

```bash
git switch -c feature/your-feature-name
```

Example:

```bash
git switch -c feature/rooms-page
```

Check:

```bash
git branch
```

---

# 17. Check Your Changes

After working on the project:

```bash
git status
```

To see detailed changes:

```bash
git diff
```

---

# 18. Add Changes

Add a specific file:

```bash
git add public/rooms.html
```

Or add all changed files:

```bash
git add .
```

Check:

```bash
git status
```

---

# 19. Commit Changes

Use a meaningful commit message:

```bash
git commit -m "Add rooms page"
```

Examples:

```bash
git commit -m "Add room cards"

git commit -m "Create booking API"

git commit -m "Fix login validation"

git commit -m "Update admin dashboard"
```

---

# 20. Push Your Branch

For the first push:

```bash
git push -u origin feature/rooms-page
```

After that:

```bash
git push
```

---

# 21. Create a Pull Request

After pushing:

1. Open the GitHub repository.
2. Open your branch.
3. Create a Pull Request.
4. Describe what you changed.
5. Request review from the Team Leader.
6. Fix review comments if required.
7. Merge after approval.

Workflow:

```text
feature/rooms-page
        ↓
Pull Request
        ↓
Code Review
        ↓
main
```

---

# 22. After Your Feature Is Merged

Update your local `main`:

```bash
git switch main
git pull origin main
```

If you are continuing work on an existing feature branch:

```bash
git switch main
git pull origin main
git switch feature/your-feature-name
git merge main
```

Then resolve conflicts if Git reports any.

---

# 📋 Important Git Commands

| Command | Purpose |
|---|---|
| `git status` | Check current changes |
| `git branch` | Show branches |
| `git switch main` | Switch to main |
| `git switch -c feature/name` | Create a new branch |
| `git pull origin main` | Get latest main |
| `git add .` | Stage all changes |
| `git add file` | Stage one file |
| `git diff` | See changes |
| `git commit -m "message"` | Create a commit |
| `git push` | Push current branch |
| `git push -u origin branch` | First push of branch |
| `git merge main` | Merge main into current branch |
| `git log --oneline` | View commit history |

---

# 🔥 Example: Complete Feature Workflow

Suppose a teammate is assigned the **Login Page**.

```bash
git switch main
git pull origin main

git switch -c feature/login

# Work on login...

git status
git add .
git commit -m "Add login functionality"

git push -u origin feature/login
```

Then create the Pull Request on GitHub.

After it is merged:

```bash
git switch main
git pull origin main
```

---

# ⚠️ Common Problems

## `npm install` not working

Check:

```bash
node -v
npm -v
```

Make sure you are inside the project:

```bash
pwd
```

Then:

```bash
npm install
```

If dependencies are corrupted:

### macOS/Linux

```bash
rm -rf node_modules
npm install
```

### Windows PowerShell

```powershell
Remove-Item -Recurse -Force node_modules
npm install
```

---

## MySQL Connection Failed

Check that MySQL is running.

Check `.env`:

```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=YOUR_MYSQL_PASSWORD
DB_NAME=hotel_management
PORT=3000
SESSION_SECRET=YOUR_LOCAL_SECRET
```

Then restart Node.js:

```text
Ctrl + C
```

```bash
node server.js
```

---

## Port 3000 Already in Use

Change `.env`:

```env
PORT=3001
```

Restart:

```bash
node server.js
```

Then open:

```text
http://localhost:3001
```

---

## GitHub Permission Error

If you get an error such as:

```text
Repository not found
```

or:

```text
Permission denied
```

Check:

1. You are logged into the correct GitHub account.
2. The Team Leader added that account as a collaborator.
3. The GitHub invitation was accepted.
4. Git is authenticated with the correct account.

Check the remote:

```bash
git remote -v
```

---

# ⚔️ Merge Conflicts

If Git shows:

```text
<<<<<<< HEAD
your code
=======
other code
>>>>>>> main
```

Open the file and decide which code should remain.

After fixing:

```bash
git add .
git commit -m "Resolve merge conflict"
git push
```

If you are unsure about a conflict, ask the Team Leader before deleting either side.

---

# 👥 Team Collaboration Rules

1. Pull the latest `main` before starting a new task.
2. Use a separate feature branch.
3. Keep commits small and meaningful.
4. Do not commit `.env`.
5. Do not commit `node_modules`.
6. Do not directly overwrite another teammate's work.
7. Use Pull Requests for feature merging.
8. Tell the team before making major database changes.
9. Pull `main` after important merges.
10. Never commit passwords or API keys.

---

# 🔄 Daily Start Routine

Every time you start working:

```bash
cd hotel-management

git switch main
git pull origin main

git switch -c feature/your-task
```

Then work on your feature.

At the end:

```bash
git status
git add .
git commit -m "Describe your changes"
git push -u origin feature/your-task
```

Create a Pull Request.

---

# 🛑 Before Asking for Help

Send:

```bash
git status
node -v
npm -v
```

Also send the **complete error message**.

Do not only say:

```text
"It is not working."
```

Send the command you ran and the actual error.

---

# 🏗️ Current Project Stack

```text
Frontend
├── HTML
├── CSS
└── JavaScript

Backend
├── Node.js
└── Express.js

Database
└── MySQL

Authentication
├── bcrypt
└── express-session

Environment
└── dotenv

Version Control
├── Git
└── GitHub
```

---

# ⚡ Quick Start

For a developer who already has Git, Node.js, VS Code and MySQL installed:

```bash
git clone https://github.com/Ankit-Patel-Dev/hotel-management.git
cd hotel-management
npm install
```

Create `.env`:

```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=YOUR_MYSQL_PASSWORD
DB_NAME=hotel_management
PORT=3000
SESSION_SECRET=YOUR_LOCAL_SECRET
```

Import:

```text
database/hotel.sql
```

Start MySQL.

Then:

```bash
node server.js
```

Open:

```text
http://localhost:3000
```

Database test:

```text
http://localhost:3000/api/test
```

Rooms API:

```text
http://localhost:3000/api/rooms
```

---

# 📚 Official Documentation

Git:
https://git-scm.com/

GitHub:
https://docs.github.com/

Node.js:
https://nodejs.org/

Express:
https://expressjs.com/

MySQL:
https://dev.mysql.com/doc/

VS Code:
https://code.visualstudio.com/

---

# 🏨 Project Information

**Project:** Hotel Management System  
**Team:** Innova  
**Institute:** IERT, Prayagraj  
**Repository:** `hotel-management'.
