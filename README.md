# Titan Gym Management System (Front-Desk Station)

A lightweight, zero-maintenance local web application designed for a single receptionist on a front-desk laptop to handle member check-in, subscription tracking, and gym class timetables with zero operational friction.

## Highlights
- **Zero External Dependencies**: Powered by Node.js 24's native `node:sqlite` (`DatabaseSync`) and native `node:http`. No `npm install` or `node_modules` required.
- **⚡ Fast Check-In Station**: Live search with hotkey (`/`), one-key Enter check-in, and Web Audio API audio feedback.
- **Strict Subscription Status Logic**: Real-time enforcement for active, expiring soon, expired, unpaid, or no-plan members with receptionist override capabilities.
- **📅 Class Timetable**: Full Mon–Sun schedule with trainer, room, and capacity tracking.
- **⚠️ Renewal Alerts**: Proactive 7-day expiration watchlist and expired member tracking.
- **1-Click Launch**: Double-click `start.bat` on Windows to start the server and open the browser.

## Quick Start

### 1. Requirements
- Node.js v22.5.0+ or Node.js v24+ (uses native `node:sqlite`).

### 2. Launch
- **Windows (1-Click)**: Double-click `start.bat`.
- **Terminal**:
  ```bash
  node server.js
  ```
  Open `http://localhost:3000` in your web browser.

### 3. Seed Sample Data (Optional)
To populate the database with realistic sample members, subscriptions, and classes:
```bash
node seed.js
```

### 4. Run Automated Tests
```bash
node test_system.js
```
