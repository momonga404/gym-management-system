# Xtreme Gym Management System

Xtreme Gym is a local front-desk application for member check-in, subscription tracking, attendance, and class scheduling. It is designed for a single gym workstation and stores operational data in a local SQLite database.

## Features

- Fast member search and check-in workflow
- Subscription status tracking for active, expiring, expired, unpaid, and no-plan members
- Receptionist override logging for exceptional check-ins
- Weekly class timetable with instructor, room, and capacity details
- Dashboard metrics and renewal alerts
- Local SQLite persistence with no external services

## Requirements

- Node.js 22.5.0 or newer

The application uses Node.js native `node:sqlite` and `node:http`, so no runtime npm dependencies are required.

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

## Project Structure

```text
server.js          HTTP server and API routes
db.js              SQLite schema and database connection
seed.js            Sample data generator
public/            Browser client assets
start.bat          Windows launcher
test_system.js     End-to-end system tests
```

## Data and Git

Runtime databases, SQLite journal files, logs, environment files, and temporary files are excluded by `.gitignore`. Do not commit local member or attendance data.
