# PhD Manager

A university administrator can register a doctoral student, link a thesis to their profile, schedule a defense and send a reminder. The student signs in to read the message and submit a report. The administrator can then retrieve the file from the same application.

**React 18 · Tailwind CSS · Node.js · Express · MySQL 8**

[Try the local demo](#local-demo) · [Data model](#data-model) · [Original report in French](docs/report_fr.pdf) · [Tests](#verification)

## Two views of the same workflow

| Administrator | Doctoral student |
| --- | --- |
| Create a student profile and account in one transaction | Sign in to a personal inbox |
| Register a thesis with its start and defense dates | Read individual and group announcements |
| Select message recipients or select the whole cohort | Submit a document up to 5 MB |
| Review enrollment counts, defense dates and submissions | Access student features only |

The demo opens with six fictional students, five theses and three upcoming defenses. A past defense date does not establish that the student graduated. The dashboard reports dates and enrollment status separately.

## Local demo

Use Node.js 22 or 24, npm and a running MySQL 8 instance. The interface is in French.

1. Clone the repository and install dependencies.

~~~sh
git clone https://github.com/marouane-zemrani/PhD-Management-System.git
cd PhD-Management-System
npm ci
~~~

2. In MySQL, create an empty database named **phd_manager_demo**. Use a dedicated account with CREATE TEMPORARY TABLES on that database. Copy **backend/.env.example** to **backend/.env** and fill in the DB settings. No administrator credentials are required for demo mode.
3. Build the interface and start the demo.

~~~sh
npm run build
npm run demo
~~~

Open [localhost on port 5052](http://127.0.0.1:5052). The terminal prints a temporary password for both **admin@example.org** and **student1@example.org**. Use separate browser profiles for simultaneous sessions.

**Try it** — As the administrator, send a message to Lina Exemple. Sign out, sign in as student1 and open Notifications. Submit a small PDF under Documents. Sign back in as the administrator to download the file.

Press Ctrl+C to exit. Demo records live in connection-scoped temporary tables. Uploads use a temporary directory. Restarting creates a new dataset and password.

## Data model

![Relationships between user accounts, doctoral students, theses, documents and notifications](docs/images/data_model.png)

[MySQL schema](database/schema.sql) · [Express routes](backend/server.js) · [React components](src/components)

The server resolves the student profile through **doctorants.user_id**. Student and login IDs can differ. The API checks the session and role before serving records or files. The notification form requires at least one explicit recipient.

## Verification

~~~sh
npm run check
npm test -- --watchAll=false --runInBand
~~~

The API test uses one administrator and two students to check login, role restrictions, duplicate registration, thesis dates, dashboard counts, message delivery, file ownership, download and logout. It requires the demo database settings. Temporary tables omit foreign keys, so the test does not validate permanent database constraints. React tests use simulated responses to check navigation for both roles.

## Persistent local mode

Use a separate, empty development database. The supplied SQL script creates and selects **gestion_doctorants**. If that name is already in use, edit both database statements to use a new name before running the script. Set DB_NAME accordingly and grant the application account SELECT and INSERT on the five tables.

Set ADMIN_EMAIL and a unique ADMIN_PASSWORD of at least 12 characters in backend/.env. Run **npm run create-admin** once, then remove ADMIN_PASSWORD. After building, run **npm run server** and visit [port 5000](http://127.0.0.1:5000). For frontend development, **npm run dev** runs React and the API with a proxy to port 5000.

## Project history and scope

Developed at **EMINES, Mohammed VI Polytechnic University** from October 2024 to March 2025 by **Marouane Zemrani, Mohamed Mohssine, Yassir Zaki and Samy Lakhnati**. Marouane initialized the original repository under the name LightnninGG. Mohamed pushed the original application code. This independent copy is based on the [team snapshot](https://github.com/RedaMohssine/Phd_Manager/tree/dcd6cf1cd5e1f822ea4ca6c81bce27877b0a80ab).

This edition adds the isolated demo, role checks, transactional registration, dashboard revisions and automated tests. The historical report describes the original implementation. The current local version uses one-hour server-side sessions and HttpOnly cookies, scrypt for new passwords and a bcrypt fallback for existing hashes. Files are submitted as binary requests and downloaded through an administrator route.

This is an academic prototype for local use with fictional data. Sessions are held in memory. Uploads have size and extension checks only. Before deployment, review dependencies, add rate limiting and file scanning, and plan HTTPS, session storage and data retention. Editing and deleting student profiles are outside the current interface.
