# MediConnect Hospital Management System — Project Documentation & Interview Guide

---

## 1. Executive Summary & Project Overview

### 1.1 Project Title
**MediConnect Hospital Management System (HMS) — Staff Employee Portal**

### 1.2 Purpose & Scope
MediConnect is an enterprise-grade hospital management platform providing role-isolated portals for four key healthcare user groups:
1. **Hospital Administration (Admin)**: Hospital operations, resource planning, staff records, doctor management, financial approvals, audit logs.
2. **Medical Practitioners (Doctors)**: Patient appointments, clinical history, prescription writing, consultation fee tracking, diagnostic reports.
3. **Patients**: Self-service appointment booking, prescription review, billing/invoice payments, doctor discovery, feedback submission.
4. **Hospital Staff & Healthcare Support Employees (Staff Portal)**: Nurses, Housekeeping/Cleaning staff, Security personnel, Ward boys, Lab technicians, and Pharmacists. Enables self-service shift tracking, attendance check-in/out, leave requests, daily ward duty tasks, salary & payslip generation, and hospital notices.

---

## 2. System Architecture & Technology Stack

```
+---------------------------------------------------------------------------------+
|                                 CLIENT TIER                                     |
|               React 18 Single Page Application (SPA) - Port 3000                |
|  - Modern Hospital-Themed Responsive UI (Deep Blue & Clean White)               |
|  - React Router v6 Client-Side Routing with Protected Route Wrappers            |
|  - Axios HTTP Client with JWT Interceptors & Automatic Session Recovery         |
|  - Printable Payslip CSS Media Queries & Real-Time Polling Engine               |
+----------------------------------------+----------------------------------------+
                                         | HTTP / RESTful JSON APIs
                                         v
+---------------------------------------------------------------------------------+
|                                APPLICATION TIER                                 |
|                       Node.js + Express.js - Port 5000                          |
|  - Modular Express Routers (/api/auth, /api/staff, /api/doctor, /api/admin)     |
|  - Strict Role-Based Access Control (RBAC) Middleware                           |
|  - Bcrypt Password Hashing + JSON Web Token (JWT) Generation                    |
|  - Input Sanitization, XSS Mitigation, and Controller Error Handling            |
+----------------------------------------+----------------------------------------+
                                         | MySQL2 Connection Pool (Promise-based)
                                         v
+---------------------------------------------------------------------------------+
|                                 DATABASE TIER                                   |
|                             MySQL 8.0 Relational DB                             |
|  - 10+ Relational Tables with Foreign Key Constraints & Referential Integrity   |
|  - Audit Trail Engine (audit_logs & account_activity)                           |
|  - Connection Pooling with Environment Variable Credential Isolation            |
+----------------------------------------+----------------------------------------+
```

### 2.1 Technology Stack Details
* **Frontend**: React 18, React Router DOM v6, Axios, Native Modern CSS3 (Grid, Flexbox, CSS Variables, Print Media Queries).
* **Backend**: Node.js v24+, Express.js 4, `mysql2/promise`, `jsonwebtoken` (JWT), `bcryptjs`, `cors`, `dotenv`.
* **Database**: MySQL 8.0 with InnoDB Storage Engine for ACID transaction compliance.
* **Security & Auth**: Dual-mode auth (JWT in HTTP Authorization header + HttpOnly Cookies), salted password hashing (Bcrypt 10 rounds), parameterized SQL statements preventing SQL Injection (SQLi), role isolation preventing Insecure Direct Object References (IDOR).

---

## 3. Staff Employee Portal — Functional Specifications

The Staff Portal encompasses 11 core operational modules:

| # | Module | Description & Key Capabilities |
|---|---|---|
| **1** | **Authentication & Sign-In** | Dual-identifier login supporting either **Employee Code** (`STF-0001`) or **Work Email** (`nurse@hospital.com`). Strict role validation rejects other roles with HTTP 403 Forbidden. Features show/hide password toggle and password reset administrative guidance. |
| **2** | **Employee Dashboard** | Real-time shift banner, one-click attendance Check-In / Check-Out with immediate visual confirmation, KPI summary cards (Total Duties, Pending, Completed, Leaves, Notifications, Assigned Tickets), and quick access navigation grid. |
| **3** | **My Profile** | Visual employee card with avatar initial/photo, Employee ID, designation, department, shift timing, assigned ward area, joining date, gender, and date of birth. Includes an inline editor for permitted personal contact details (mobile, emergency contact, residential address). |
| **4** | **My Attendance** | Daily punch clock, live calculation of daily working hours, monthly attendance breakdown (Total Days, Present, Absent, Leaves, Average Daily Working Hours), and 60-day historical attendance table. |
| **5** | **My Schedule** | Interactive 7-day calendar strip showing shift names, start/end hours, assigned areas, and scheduled weekly off days, accompanied by an upcoming 14-day schedule overview table. |
| **6** | **Leave Management** | Balance tracker for Casual (12/yr), Sick (10/yr), and Emergency (5/yr) leaves. Interactive leave request form with start/end date picker, automatic duration calculation, reason textarea, and request history table with status badges (*Pending*, *Approved*, *Rejected*). |
| **7** | **My Duties & Tasks** | Daily ward assignment manager. Employees can log new duties with category (Patient Care, Sanitization, Transport, Security, Bio-Waste), priority (*Low*, *Medium*, *High*, *Urgent*), due date, and observations. Allows updating status across *Pending*, *In Progress*, and *Completed*. |
| **8** | **Salary & Payslips** | Itemized earnings (Basic Salary, HRA, Transport, Medical) vs. deductions (PF, Professional Tax, Other), net take-home salary computation, historical payroll records, and a dedicated **Print / Download Payslip** feature with specialized `@media print` styling. |
| **9** | **Notifications System** | Real-time notification feed covering shift adjustments, leave approvals/rejections, task updates, and hospital announcements. Includes single mark-as-read, mark-all-as-read, and dynamic navbar unread badge counters. |
| **10** | **Change Password** | Self-service credential update enforcing strong password complexity (minimum 8 characters, uppercase, lowercase, numeric digits). Compares against existing bcrypt hash before updating. |
| **11** | **Secure Session Termination** | Interactive logout with browser confirmation dialog (`window.confirm`), clearing server cookies and browser localStorage tokens before safely redirecting to the login portal. |

---

## 4. Database Architecture & Schema Design

### 4.1 Key Table Specifications

#### 1. `rbac_users`
Central authentication and identity table across all hospital portals.
```sql
CREATE TABLE rbac_users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_code VARCHAR(32) UNIQUE,
  role ENUM('Admin','Doctor','Staff','Patient') NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  mobile VARCHAR(20),
  gender ENUM('Male','Female','Other'),
  dob DATE,
  blood_group VARCHAR(10),
  address TEXT,
  emergency_contact VARCHAR(20),
  last_login_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### 2. `hospital_staff`
Master clinical and support employee metadata table.
```sql
CREATE TABLE hospital_staff (
  id INT AUTO_INCREMENT PRIMARY KEY,
  staff_code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  role VARCHAR(60) NOT NULL,
  department_id INT,
  shift VARCHAR(60) NOT NULL,
  assigned_area VARCHAR(120) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  status ENUM('Active','On Leave','Inactive') DEFAULT 'Active',
  designation VARCHAR(100),
  joining_date DATE,
  casual_leave_balance INT DEFAULT 12,
  sick_leave_balance INT DEFAULT 10,
  emergency_leave_balance INT DEFAULT 5,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (department_id) REFERENCES departments(id)
);
```

#### 3. `staff_attendance`
Daily punch records and working hour audits.
```sql
CREATE TABLE staff_attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  staff_id INT NOT NULL,
  user_id INT NOT NULL,
  attendance_date DATE NOT NULL,
  check_in_time DATETIME,
  check_out_time DATETIME,
  working_hours DECIMAL(4,2) DEFAULT 0.00,
  status ENUM('Present','Absent','Leave','Half Day') DEFAULT 'Present',
  notes VARCHAR(255),
  UNIQUE KEY unique_daily_attendance (staff_id, attendance_date),
  FOREIGN KEY (staff_id) REFERENCES hospital_staff(id) ON DELETE CASCADE
);
```

#### 4. `staff_schedules`
Duty rosters, shift rotations, and departmental assignments.
```sql
CREATE TABLE staff_schedules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  staff_id INT NOT NULL,
  schedule_date DATE NOT NULL,
  shift_name VARCHAR(60) NOT NULL,
  shift_start TIME NOT NULL,
  shift_end TIME NOT NULL,
  department VARCHAR(100),
  assigned_area VARCHAR(120),
  is_day_off TINYINT(1) DEFAULT 0,
  notes VARCHAR(255),
  UNIQUE KEY unique_daily_schedule (staff_id, schedule_date),
  FOREIGN KEY (staff_id) REFERENCES hospital_staff(id) ON DELETE CASCADE
);
```

#### 5. `staff_leaves`
Leave applications, approval tracking, and administrative remarks.
```sql
CREATE TABLE staff_leaves (
  id INT AUTO_INCREMENT PRIMARY KEY,
  staff_id INT NOT NULL,
  user_id INT NOT NULL,
  leave_type ENUM('Casual','Sick','Emergency','Other') NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_days INT NOT NULL,
  reason TEXT NOT NULL,
  status ENUM('Pending','Approved','Rejected') DEFAULT 'Pending',
  admin_remarks TEXT,
  reviewed_by INT,
  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (staff_id) REFERENCES hospital_staff(id) ON DELETE CASCADE
);
```

#### 6. `staff_salary`
Itemized compensation, allowance breakdowns, and payment state.
```sql
CREATE TABLE staff_salary (
  id INT AUTO_INCREMENT PRIMARY KEY,
  staff_id INT NOT NULL,
  month VARCHAR(7) NOT NULL, -- Format: YYYY-MM
  basic_salary DECIMAL(10,2) NOT NULL,
  hra DECIMAL(10,2) DEFAULT 0.00,
  transport_allowance DECIMAL(10,2) DEFAULT 0.00,
  medical_allowance DECIMAL(10,2) DEFAULT 0.00,
  pf_deduction DECIMAL(10,2) DEFAULT 0.00,
  tax_deduction DECIMAL(10,2) DEFAULT 0.00,
  other_deductions DECIMAL(10,2) DEFAULT 0.00,
  net_salary DECIMAL(10,2) NOT NULL,
  payment_status ENUM('Pending','Paid') DEFAULT 'Pending',
  payment_date DATE,
  UNIQUE KEY unique_monthly_salary (staff_id, month),
  FOREIGN KEY (staff_id) REFERENCES hospital_staff(id) ON DELETE CASCADE
);
```

#### 7. `staff_tasks`
Daily clinical and operational duty logging.
```sql
CREATE TABLE staff_tasks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  staff_id INT NOT NULL,
  title VARCHAR(160) NOT NULL,
  category VARCHAR(80) DEFAULT 'General Duty',
  priority ENUM('Low','Medium','High','Urgent') DEFAULT 'Medium',
  description TEXT,
  due_date DATE,
  status ENUM('Pending','In Progress','Completed') DEFAULT 'Pending',
  completion_notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (staff_id) REFERENCES hospital_staff(id) ON DELETE CASCADE
);
```

---

## 5. REST API Architecture

All endpoints under `/api/staff` are gated behind `authenticate` and `authorize('Staff')` middleware.

| Method | Endpoint | Description | Request Body / Query Params |
|---|---|---|---|
| `POST` | `/api/auth/staff/login` | Staff Authentication | `{ email: "STF-0001", password: "..." }` |
| `GET` | `/api/staff/dashboard` | Aggregated dashboard metrics | None (JWT context) |
| `GET` | `/api/staff/profile` | Retrieve employee profile | None |
| `PUT` | `/api/staff/profile` | Update personal details | `{ mobile, emergency_contact, address }` |
| `PUT` | `/api/staff/profile/password` | Update account password | `{ current_password, new_password, confirm_password }` |
| `GET` | `/api/staff/attendance` | Attendance records & monthly stats | None |
| `POST` | `/api/staff/attendance/check-in` | Punch clock IN | None |
| `POST` | `/api/staff/attendance/check-out` | Punch clock OUT | None |
| `GET` | `/api/staff/schedule` | Weekly & upcoming shift calendar | None |
| `GET` | `/api/staff/leaves` | Leave balances & past applications | None |
| `POST` | `/api/staff/leaves` | Apply for leave | `{ leave_type, start_date, end_date, reason }` |
| `GET` | `/api/staff/tasks` | Retrieve assigned tasks | None |
| `POST` | `/api/staff/tasks` | Create / log new duty | `{ title, category, priority, due_date, description }` |
| `PUT` | `/api/staff/tasks/:id` | Update duty status | `{ status: "Completed", completion_notes: "..." }` |
| `GET` | `/api/staff/salary` | Monthly payslip & payroll history | None |
| `GET` | `/api/staff/notifications` | Staff announcements & alerts | None |
| `PUT` | `/api/staff/notifications/:id/read` | Mark single notice read | URL parameter `id` |
| `PUT` | `/api/staff/notifications/read-all` | Mark all notices read | None |

---

## 6. Security & Role-Based Access Control (RBAC)

1. **Defense-in-Depth Principle**:
   - Authentication verifies identity via signed JWT tokens (stored in memory/localStorage + HttpOnly cookie).
   - Authorization strictly verifies that `req.user.role === 'Staff'`. A Doctor or Admin attempting to call `/api/staff/*` is rejected immediately with `403 Forbidden`.
2. **Context-Derived Resource Ownership (No IDOR)**:
   - Staff members cannot access or modify another employee's records.
   - Endpoints do not accept arbitrary `staff_id` in request payloads; instead, `staff_id` is derived securely on the server from `req.user.id` using `findStaffForUser()`.
3. **Password Security**:
   - Passwords hashed using standard `bcrypt` with salt rounds = 10.
   - Plaintext passwords never stored or returned in any API response.
   - Complexity enforced: minimum 8 characters with lowercase, uppercase, and numbers.
4. **SQL Injection Defense**:
   - Prepared statements with placeholders (`?`) utilized for all dynamic queries via `mysql2/promise`.
5. **Audit Logging**:
   - Sensitive state transitions (check-in, check-out, password changes, leave submissions) automatically recorded in the `audit_logs` table with user ID, action, timestamp, and IP address.

---

## 7. Technical Interview Questions & Model Answers

### Category 1: Project Overview & System Design

#### Q1. Can you describe the high-level architecture of your Hospital Management System?
**Model Answer:**
> "The MediConnect HMS is designed around a decoupled, three-tier architecture:
> 1. **Client Tier**: A responsive React 18 Single Page Application styled with modern CSS, featuring client-side route guards, custom hooks for real-time polling, and CSS print media support for payslips.
> 2. **Application Tier**: A modular Node.js/Express.js RESTful API engine with role-based routing, JWT authentication, and centralized error-handling middleware.
> 3. **Database Tier**: MySQL 8.0 with InnoDB tables enforcing foreign key constraints and relational integrity across users, staff profiles, attendance, schedules, leaves, and payroll.
> The key design philosophy is **strict role isolation** — Admin, Doctor, Staff, and Patient portals run from a shared repository but enforce independent authentication barriers, navigation hierarchies, and isolated data scopes."

#### Q2. Why did you choose MySQL over a NoSQL database (like MongoDB) for this hospital project?
**Model Answer:**
> "Healthcare and hospital administration systems require **strong ACID compliance** and transactional integrity. In our system:
> - Attendance calculations directly tie into payroll and leave balances.
> - Relational integrity (e.g., cascading deletes when a staff record is removed, or foreign keys linking schedules and tasks to specific staff members) prevents orphaned records.
> - Structured schemas ensure that financial attributes (basic salary, HRA, PF deductions) remain mathematically consistent and strictly typed.
> NoSQL is advantageous for unstructured data, but for financial, operational, and clinical records where consistency is paramount, MySQL with InnoDB is the industry standard."

---

### Category 2: Backend & Database Engineering

#### Q3. How do you prevent race conditions or duplicate check-ins when an employee punches attendance?
**Model Answer:**
> "We enforce duplicate prevention at both the database layer and the application layer:
> 1. **Database Constraint**: The `staff_attendance` table defines a unique composite key: `UNIQUE KEY unique_daily_attendance (staff_id, attendance_date)`. This guarantees at the database engine level that no more than one record can exist for a given employee on any single day.
> 2. **Application Validation**: The `POST /api/staff/attendance/check-in` handler queries for an existing record on `CURDATE()`. If `check_in_time` already exists, the server aborts with a `400 Bad Request` ('You have already checked in today').
> If two concurrent requests arrive simultaneously, the second write will trigger an `ER_DUP_ENTRY` error from MySQL, which our database error handler safely catches."

#### Q4. How is the working hours duration calculated upon check-out?
**Model Answer:**
> "When the staff member calls `/api/staff/attendance/check-out`, the server validates that a valid check-in exists and check-out has not yet occurred. It then computes working hours directly using MySQL's native date functions:
> ```sql
> UPDATE staff_attendance 
> SET check_out_time = NOW(), 
>     working_hours = ROUND(TIMESTAMPDIFF(MINUTE, check_in_time, NOW()) / 60.0, 2)
> WHERE id = ?
> ```
> Using `TIMESTAMPDIFF(MINUTE, ...)` divided by `60.0` ensures exact precision down to two decimal places (e.g., 7 hours 45 minutes computes accurately to 7.75 hours) and avoids timezone drift issues between Node.js runtime and database server clocks."

#### Q5. How does your connection pooling work in Node.js?
**Model Answer:**
> "We utilize `mysql2/promise` with `createPool()`. Rather than opening and tearing down a TCP handshake for every incoming HTTP request, the pool maintains a configurable set of reusable connections. 
> Whenever an endpoint invokes `db.query()`, a connection is automatically leased from the pool, the prepared statement is executed, and the connection is returned to the pool. This drastically cuts latency and protects MySQL from thread exhaustion under high concurrent traffic."

---

### Category 3: Security, Authentication & RBAC

#### Q6. What is the difference between Insecure Direct Object References (IDOR) and how did you prevent it in the Staff Portal?
**Model Answer:**
> "IDOR occurs when an application exposes a reference to an internal object (such as `/api/staff/salary?staff_id=4`) and trusts user-supplied input without verifying ownership, allowing Employee #3 to view Employee #4's salary simply by modifying the parameter.
> We eliminated IDOR entirely by adopting **context-derived authorization**:
> - Endpoints do not accept `staff_id` from query parameters or request bodies.
> - The server extracts the authenticated `user_id` directly from the verified JWT payload (`req.user.id`).
> - It resolves the matching staff record via `findStaffForUser(req.user)`.
> - All queries filter strictly by `WHERE staff_id = ?`, using only the server-resolved ID. It is architecturally impossible for a staff member to view or alter another staff member's attendance, leaves, or salary."

#### Q7. Explain how the dual-login mechanism (Employee ID vs. Email) works in the backend.
**Model Answer:**
> "In `authcontroller.js`, the login handler receives a raw identifier string:
> 1. It normalizes the string and sanitizes special characters.
> 2. It queries `rbac_users` joined with `hospital_staff`:
>    ```sql
>    SELECT u.*, u.password_hash 
>    FROM rbac_users u
>    LEFT JOIN hospital_staff hs ON hs.email = u.email
>    WHERE u.role = 'Staff' AND (u.email = ? OR u.user_code = ? OR hs.staff_code = ?)
>    LIMIT 1
>    ```
> 3. If the input matches either the employee's work email (`nurse@hospital.com`), their user code (`STF-U-00013`), or their staff badge ID (`STF-0001`), the user entity is retrieved.
> 4. We then verify the password using `bcrypt.compare()`. If valid, a signed JWT is returned along with role redirection data."

#### Q8. How do you protect against Cross-Site Scripting (XSS) and SQL Injection (SQLi)?
**Model Answer:**
> - **SQLi**: All dynamic parameters are passed as bindings to prepared statements (`?` syntax in `mysql2`). Values are never concatenated into SQL query strings.
> - **XSS**: All user inputs in request bodies are passed through `sanitizeString()` helpers to strip malicious script payloads. Furthermore, React automatically escapes dynamic values in JSX expressions before injecting them into the DOM, preventing script execution."

---

### Category 4: Frontend Architecture & User Experience

#### Q9. How do you handle protected routing and role switching in the React frontend?
**Model Answer:**
> "We implement a high-order `<Protected>` wrapper component around React Router v6:
> 1. The application state stores role-isolated sessions (`hms_staff_user`, `hms_doctor_user`, etc.) in `localStorage`.
> 2. When a user navigates to `/staff/*`, `<Protected role="Staff">` checks if a valid session exists with `role === 'Staff'`.
> 3. If absent or invalid, it immediately navigates them to `/staff/login` with `replace: true`.
> 4. If valid, it mounts the `<RoleLayout>`, injecting the custom `<Sidebar>` and `<Topbar>` with the appropriate navigation routes."

#### Q10. How does the payslip printing/downloading feature work?
**Model Answer:**
> "Rather than relying on heavy third-party PDF generation libraries that inflate bundle size, we leveraged native browser printing capabilities paired with **CSS `@media print` rules**:
> 1. The payslip container is assigned a `.printable-payslip` class.
> 2. Inside `index.css`:
>    ```css
>    @media print {
>      body * { visibility: hidden; }
>      .printable-payslip, .printable-payslip * { visibility: visible; }
>      .printable-payslip { position: absolute; left: 0; top: 0; width: 100%; }
>      .no-print { display: none !important; }
>    }
>    ```
> 3. When the user clicks **Download / Print Payslip**, `window.print()` is triggered. The browser hides the sidebar, topbar, and background elements, cleanly rendering only the formatted payslip suitable for physical printing or saving as a PDF."

---

### Category 5: Real-World Scenarios & Scalability

#### Q11. If this hospital expanded from 50 to 10,000 employees, what bottlenecks would you anticipate, and how would you optimize the system?
**Model Answer:**
> "At 10,000 employees, the primary bottlenecks would be:
> 1. **Morning Check-In Peak Traffic**: Thousands of check-in requests within a 15-minute window.
>    - *Solution*: Introduce Redis caching for user sessions and staff profiles to eliminate repeated database lookups. Use an asynchronous message queue (e.g., RabbitMQ or BullMQ) to absorb high-velocity check-in events and write them to MySQL in batches.
> 2. **Database Query Performance on Attendance History**:
>    - *Solution*: Add composite indexes on `staff_attendance(staff_id, attendance_date DESC)`. Partition historical attendance tables by calendar year.
> 3. **Polling vs. Push Notifications**:
>    - *Solution*: Currently, the frontend uses interval polling (`usePolling()`). At 10,000 users, this causes unnecessary HTTP overhead. We would migrate to **WebSockets (Socket.IO)** or **Server-Sent Events (SSE)** so the backend only broadcasts updates when shifts or notices change."

#### Q12. What was the most challenging technical hurdle you solved during this project?
**Model Answer:**
> "One of the most nuanced challenges was **multi-identifier role-isolated authentication**. 
> In a busy hospital, support staff (orderlies, security, cleaning staff) often identify themselves by their physical plastic badge number (e.g. `STF-0002`), while administrative systems rely on emails.
> Ensuring that a nurse could log in using either their Staff ID or Email, while strictly barring doctors or administrators with identical credentials from accessing unauthorized staff endpoints, required deep normalization in the authentication query and careful coordination between `rbac_users` and `hospital_staff` tables without compromising query latency or security isolation."

---

## 8. Quick 2-Minute Project Pitch (For Interview Introductions)

> *"In this project, I developed an enterprise-grade Hospital Management System called **MediConnect**, with specialized engineering on the **Staff Employee Portal**. 
> While most hospital systems prioritize doctors and patients, healthcare support staff—nurses, ward boys, cleaning crews, and security guards—have distinct operational workflows. 
> I built a modern, responsive Single Page Application with React 18 and a Node.js/Express REST backend backed by MySQL. It covers 11 complete modules including dual-identifier login by Employee ID or email, one-click attendance check-in/out with automated working-hour computation, weekly visual shift schedules, leave balance quotas with request tracking, daily ward task management with status transitions, itemized printable salary slips, and role-based access control that prevents any cross-role data leakage. 
> The architecture emphasizes security, clean database normalization, and realistic healthcare operational workflows."*
