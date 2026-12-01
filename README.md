# Xtreme Gym Management System

Xtreme Gym is a local front-desk application for member check-in, subscription tracking, attendance, and class scheduling. It is designed for a single gym workstation and stores operational data in a local SQLite database.

## Features

- Fast member search and check-in workflow
- Subscription status tracking for active, expiring, expired, unpaid, and no-plan members
- Receptionist override logging for exceptional check-ins
- Weekly class timetable with instructor, room, and capacity details
- Dashboard metrics and renewal alerts
- Local SQLite persistence with no external services

## Desktop App

Gymnast can be installed as a native Windows desktop application. The desktop shell starts the local backend automatically, keeps SQLite data in the Windows application data directory, prevents duplicate app windows, and creates Start Menu and Desktop shortcuts.

Install dependencies and launch the development desktop app:

```powershell
npm install
npm run desktop
```

Build the Windows installer:

```powershell
npm run dist
```

The installer is written to `release/` as `Gymnast-Front-Desk-Setup-<version>.exe`. The same build also creates a portable Windows executable.

For a flash-drive or direct-copy sale, build only the portable version:

```powershell
npm run dist:portable
```

Copy only the generated portable `.exe` to a customer folder, USB drive, or another laptop and run it directly. On first launch it creates a `Gymnast Front Desk.lnk` shortcut on that computer's Desktop. It starts its local backend inside the app and stores that gym's SQLite database, including uploaded logos, in a `Gymnast Data` folder beside the executable. Each copied portable executable has its own data folder, so a new customer starts with an empty database. No Node.js installation, separate server, or internet connection is required on the destination computer.

For local development or server troubleshooting, the browser mode remains available with `npm start`.

## Requirements

- Node.js 22.5.0 or newer

The application uses Node.js native `node:sqlite` and `node:http`; Electron and electron-builder are development dependencies used for the desktop build.

## Run the Application

From the project directory:

```powershell
npm start
```

Open [http://localhost:3000](http://localhost:3000) in a browser. To use another port:

```powershell
$env:PORT = "3001"
npm start
```

On Windows, `start.bat` can also launch the server and open the application.

## Seed Sample Data

Populate the local database with sample members, subscriptions, classes, and attendance records:

```powershell
npm run seed
```

The generated `*.db` and SQLite journal files are ignored by Git.

## Test

Run the comprehensive system test suite:

```powershell
npm test
```

The tests start an isolated server on port `3999`, exercise the API, and verify static asset serving.

## API Health Check

When the server is running, use this endpoint to confirm it is available:

```text
GET /api/health
```

## Deploy to Netlify

The `netlify.toml` file publishes `public/` as the static site and routes `/api/*` to the Netlify Function in `netlify/functions/api.js`.

Install dependencies and deploy with the Netlify CLI:

```powershell
npm install
npx netlify login
npx netlify deploy --prod
```

The app uses SQLite. Netlify Functions only provide ephemeral `/tmp` storage, so data can be lost when a function instance is replaced. Use an external persistent database before using the Netlify deployment for production data.

## Project Structure

```text
server.js          HTTP server and API routes
electron.js        Native desktop shell and local server lifecycle
db.js              SQLite schema and database connection
seed.js            Sample data generator
public/            Browser client assets
start.bat          Windows launcher
test_system.js     End-to-end system tests
```

## Data and Git

Runtime databases, SQLite journal files, logs, environment files, and temporary files are excluded by `.gitignore`. Do not commit local member or attendance data.
