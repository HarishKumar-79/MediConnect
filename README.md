# Hospital Management System

This project contains:

- `backend`: Node.js + Express + MySQL REST API
- `frontend`: React application for patients, doctors, departments, appointments, and billing
- `auth`: Register and login pages backed by the MySQL `users` table

## Backend setup

1. Open a terminal in [backend](C:\Users\haris\Documents\DBMS\My files\html\case_study\hospital management\backend).
2. Install dependencies with `npm install`.
3. Copy [backend/.env.example](C:\Users\haris\Documents\DBMS\My files\html\case_study\hospital management\backend\.env.example) to `backend/.env` and update the MySQL credentials if needed.
4. Create the schema with `npm run db:setup`.
5. Load sample data with `npm run db:seed`.
6. Start the API with `npm start`.

Useful backend routes:

- `GET /api/health`
- `GET /api/patients`
- `GET /api/doctors`
- `GET /api/departments`
- `GET /api/appointments`
- `GET /api/billing`

## Frontend setup

1. Open a terminal in [frontend](C:\Users\haris\Documents\DBMS\My files\html\case_study\hospital management\frontend).
2. Install dependencies with `npm install`.
3. Copy [frontend/.env.example](C:\Users\haris\Documents\DBMS\My files\html\case_study\hospital management\frontend\.env.example) to `frontend/.env` if you want a custom backend URL.
4. Start the React app with `npm start`.

By default the frontend expects the backend at `http://localhost:5000/api`.

## Login and register

- Open [http://localhost:3000/login](http://localhost:3000/login) to sign in.
- Open [http://localhost:3000/register](http://localhost:3000/register) to create a new account.
- Registration stores the account in the MySQL `users` table automatically.
- Passwords are stored as hashes, not plain text.

## Database files

- [schema.sql](C:\Users\haris\Documents\DBMS\My files\html\case_study\hospital management\backend\src\config\schema.sql): Drops and recreates the hospital schema with foreign keys.
- [sample-data.sql](C:\Users\haris\Documents\DBMS\My files\html\case_study\hospital management\backend\src\config\sample-data.sql): Inserts sample departments, doctors, patients, appointments, and billing rows.
- [hospital_db_legacy_backup_2026-04-08.sql](C:\Users\haris\Documents\DBMS\My files\html\case_study\hospital management\backend\src\config\hospital_db_legacy_backup_2026-04-08.sql): Backup of the previous database state before normalization.

## Security and maintenance notes

- All SQL statements now use parameterized queries through `mysql2`.
- The backend validates IDs, required fields, enum values, and date formats before writing to the database.
- CORS is restricted through `CORS_ORIGINS` in the backend environment file.
- Add authentication and role-based authorization before using this in a real production environment.
