const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const pool = require('../src/config/db');

async function run() {
  const q = pool.query.bind(pool);
  
  // 1. Create tables
  await q(`CREATE TABLE IF NOT EXISTS staff_attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    staff_id INT NOT NULL,
    user_id INT NOT NULL,
    attendance_date DATE NOT NULL,
    check_in_time DATETIME DEFAULT NULL,
    check_out_time DATETIME DEFAULT NULL,
    working_hours DECIMAL(5,2) DEFAULT 0,
    status ENUM('Present','Absent','Leave','Half Day') DEFAULT 'Present',
    notes TEXT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY unique_staff_date (staff_id, attendance_date)
  )`);
  console.log('Created staff_attendance');

  await q(`CREATE TABLE IF NOT EXISTS staff_schedules (
    id INT AUTO_INCREMENT PRIMARY KEY,
    staff_id INT NOT NULL,
    schedule_date DATE NOT NULL,
    shift_name VARCHAR(80) DEFAULT 'Morning Shift',
    shift_start TIME NOT NULL,
    shift_end TIME NOT NULL,
    department VARCHAR(120) DEFAULT NULL,
    assigned_area VARCHAR(120) DEFAULT NULL,
    is_day_off TINYINT(1) DEFAULT 0,
    notes TEXT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_staff_schedule (staff_id, schedule_date)
  )`);
  console.log('Created staff_schedules');

  await q(`CREATE TABLE IF NOT EXISTS staff_leaves (
    id INT AUTO_INCREMENT PRIMARY KEY,
    staff_id INT NOT NULL,
    user_id INT NOT NULL,
    leave_type ENUM('Casual','Sick','Emergency','Other') NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    total_days INT DEFAULT 1,
    reason TEXT NOT NULL,
    status ENUM('Pending','Approved','Rejected') DEFAULT 'Pending',
    admin_remarks TEXT DEFAULT NULL,
    applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  )`);
  console.log('Created staff_leaves');

  await q(`CREATE TABLE IF NOT EXISTS staff_salary (
    id INT AUTO_INCREMENT PRIMARY KEY,
    staff_id INT NOT NULL,
    month VARCHAR(7) NOT NULL,
    basic_salary DECIMAL(12,2) DEFAULT 0,
    hra DECIMAL(12,2) DEFAULT 0,
    transport_allowance DECIMAL(12,2) DEFAULT 0,
    medical_allowance DECIMAL(12,2) DEFAULT 0,
    pf_deduction DECIMAL(12,2) DEFAULT 0,
    tax_deduction DECIMAL(12,2) DEFAULT 0,
    other_deductions DECIMAL(12,2) DEFAULT 0,
    net_salary DECIMAL(12,2) DEFAULT 0,
    payment_date DATE DEFAULT NULL,
    payment_status ENUM('Pending','Paid') DEFAULT 'Pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_staff_month (staff_id, month)
  )`);
  console.log('Created staff_salary');

  // Alter hospital_staff
  const alterCols = [
    ['casual_leave_balance', 'INT DEFAULT 12'],
    ['sick_leave_balance', 'INT DEFAULT 10'],
    ['emergency_leave_balance', 'INT DEFAULT 5'],
    ['joining_date', 'DATE DEFAULT NULL'],
    ['designation', 'VARCHAR(100) DEFAULT NULL'],
  ];
  for (const [col, def] of alterCols) {
    try { await q(`ALTER TABLE hospital_staff ADD COLUMN ${col} ${def}`); } catch(e) { /* already exists */ }
  }
  console.log('Updated hospital_staff columns');

  // 2. Seed attendance
  const attendanceRows = [
    [1, 13, 'CURDATE()', 'CONCAT(CURDATE(), " 08:55:00")', null, 0, 'Present'],
    [1, 13, 'DATE_SUB(CURDATE(), INTERVAL 1 DAY)', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), " 08:50:00")', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), " 17:05:00")', 8.25, 'Present'],
    [1, 13, 'DATE_SUB(CURDATE(), INTERVAL 2 DAY)', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), " 09:00:00")', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), " 17:00:00")', 8.00, 'Present'],
    [1, 13, 'DATE_SUB(CURDATE(), INTERVAL 3 DAY)', null, null, 0, 'Leave'],
    [1, 13, 'DATE_SUB(CURDATE(), INTERVAL 4 DAY)', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 4 DAY), " 08:45:00")', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 4 DAY), " 17:10:00")', 8.42, 'Present'],
    [1, 13, 'DATE_SUB(CURDATE(), INTERVAL 5 DAY)', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 5 DAY), " 09:05:00")', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 5 DAY), " 17:00:00")', 7.92, 'Present'],
    [1, 13, 'DATE_SUB(CURDATE(), INTERVAL 6 DAY)', null, null, 0, 'Absent'],
    [1, 13, 'DATE_SUB(CURDATE(), INTERVAL 7 DAY)', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 7 DAY), " 08:50:00")', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 7 DAY), " 17:00:00")', 8.17, 'Present'],
    [2, 14, 'CURDATE()', 'CONCAT(CURDATE(), " 07:00:00")', null, 0, 'Present'],
    [2, 14, 'DATE_SUB(CURDATE(), INTERVAL 1 DAY)', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), " 07:05:00")', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), " 15:00:00")', 7.92, 'Present'],
    [2, 14, 'DATE_SUB(CURDATE(), INTERVAL 2 DAY)', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), " 06:55:00")', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), " 15:05:00")', 8.17, 'Present'],
    [2, 14, 'DATE_SUB(CURDATE(), INTERVAL 3 DAY)', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 3 DAY), " 07:00:00")', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 3 DAY), " 15:00:00")', 8.00, 'Present'],
    [2, 14, 'DATE_SUB(CURDATE(), INTERVAL 4 DAY)', null, null, 0, 'Absent'],
    [3, 15, 'CURDATE()', 'CONCAT(CURDATE(), " 20:00:00")', null, 0, 'Present'],
    [3, 15, 'DATE_SUB(CURDATE(), INTERVAL 1 DAY)', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), " 20:00:00")', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY)+INTERVAL 1 DAY, " 06:00:00")', 10.00, 'Present'],
    [3, 15, 'DATE_SUB(CURDATE(), INTERVAL 2 DAY)', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), " 20:05:00")', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY)+INTERVAL 1 DAY, " 06:00:00")', 9.92, 'Present'],
    [3, 15, 'DATE_SUB(CURDATE(), INTERVAL 3 DAY)', null, null, 0, 'Leave'],
    [4, 16, 'CURDATE()', 'CONCAT(CURDATE(), " 09:00:00")', null, 0, 'Present'],
    [4, 16, 'DATE_SUB(CURDATE(), INTERVAL 1 DAY)', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), " 09:05:00")', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), " 17:00:00")', 7.92, 'Present'],
    [4, 16, 'DATE_SUB(CURDATE(), INTERVAL 2 DAY)', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), " 09:00:00")', 'CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), " 17:05:00")', 8.08, 'Present'],
  ];

  for (const r of attendanceRows) {
    const ci = r[3] ? r[3] : 'NULL';
    const co = r[4] ? r[4] : 'NULL';
    try {
      await q(`INSERT IGNORE INTO staff_attendance (staff_id, user_id, attendance_date, check_in_time, check_out_time, working_hours, status)
        VALUES (${r[0]}, ${r[1]}, ${r[2]}, ${ci}, ${co}, ${r[5]}, '${r[6]}')`);
    } catch(e) {}
  }
  console.log('Seeded staff_attendance');

  // 3. Seed schedules
  for (let day = 0; day <= 6; day++) {
    const dateExpr = day === 0 ? 'CURDATE()' : `DATE_ADD(CURDATE(), INTERVAL ${day} DAY)`;
    const schedules = [
      { staffId: 1, dayOff: [3, 6].includes(day), shift: 'Morning Shift', start: '09:00:00', end: '17:00:00',
        dept: day <= 1 ? 'Emergency' : day === 2 ? 'ICU' : 'General Ward',
        area: day <= 1 ? 'Emergency Ward' : day === 2 ? 'ICU Ward 2' : 'Ward A' },
      { staffId: 2, dayOff: [2, 6].includes(day), shift: 'Early Shift', start: '07:00:00', end: '15:00:00',
        dept: 'Housekeeping', area: day === 3 ? 'OT Complex' : 'All Floors' },
      { staffId: 3, dayOff: [3, 4].includes(day), shift: 'Night Shift', start: '20:00:00', end: '06:00:00',
        dept: 'Security', area: day === 2 ? 'Emergency Entrance' : 'Main Gate & Parking' },
      { staffId: 4, dayOff: [4].includes(day), shift: day === 2 ? 'Afternoon Shift' : 'Morning Shift',
        start: day === 2 ? '14:00:00' : '09:00:00', end: day === 2 ? '22:00:00' : '17:00:00',
        dept: day === 6 ? 'ICU' : (day === 2 ? 'Emergency' : 'General Ward'),
        area: day === 6 ? 'ICU Ward 1' : (day === 2 ? 'Emergency Ward' : (day === 3 ? 'Ward A' : 'Ward B & C')) },
    ];
    for (const s of schedules) {
      try {
        if (s.dayOff) {
          await q(`INSERT IGNORE INTO staff_schedules (staff_id, schedule_date, shift_name, shift_start, shift_end, is_day_off) VALUES (${s.staffId}, ${dateExpr}, 'Day Off', '00:00:00', '00:00:00', 1)`);
        } else {
          await q(`INSERT IGNORE INTO staff_schedules (staff_id, schedule_date, shift_name, shift_start, shift_end, department, assigned_area, is_day_off)
            VALUES (${s.staffId}, ${dateExpr}, '${s.shift}', '${s.start}', '${s.end}', '${s.dept}', '${s.area}', 0)`);
        }
      } catch(e) {}
    }
  }
  console.log('Seeded staff_schedules');

  // 4. Seed leaves
  const leaves = [
    [1, 13, 'Casual', 'DATE_SUB(CURDATE(), INTERVAL 3 DAY)', 'DATE_SUB(CURDATE(), INTERVAL 3 DAY)', 1, 'Personal work at home', 'Approved', 'Approved. Cover arranged.'],
    [1, 13, 'Sick', 'DATE_ADD(CURDATE(), INTERVAL 10 DAY)', 'DATE_ADD(CURDATE(), INTERVAL 11 DAY)', 2, 'Medical checkup and follow-up', 'Pending', null],
    [2, 14, 'Emergency', 'DATE_SUB(CURDATE(), INTERVAL 10 DAY)', 'DATE_SUB(CURDATE(), INTERVAL 9 DAY)', 2, 'Family emergency', 'Approved', 'Approved. Rest well.'],
    [3, 15, 'Casual', 'DATE_SUB(CURDATE(), INTERVAL 3 DAY)', 'DATE_SUB(CURDATE(), INTERVAL 3 DAY)', 1, 'Personal work', 'Approved', 'Approved.'],
    [4, 16, 'Sick', 'DATE_SUB(CURDATE(), INTERVAL 15 DAY)', 'DATE_SUB(CURDATE(), INTERVAL 14 DAY)', 2, 'Fever and cold', 'Approved', 'Get well soon.'],
    [4, 16, 'Casual', 'DATE_ADD(CURDATE(), INTERVAL 5 DAY)', 'DATE_ADD(CURDATE(), INTERVAL 5 DAY)', 1, 'Village visit', 'Pending', null],
  ];
  for (const l of leaves) {
    const remarks = l[8] ? `'${l[8]}'` : 'NULL';
    try {
      await q(`INSERT INTO staff_leaves (staff_id, user_id, leave_type, start_date, end_date, total_days, reason, status, admin_remarks)
        VALUES (${l[0]}, ${l[1]}, '${l[2]}', ${l[3]}, ${l[4]}, ${l[5]}, '${l[6]}', '${l[7]}', ${remarks})`);
    } catch(e) {}
  }
  console.log('Seeded staff_leaves');

  // 5. Seed salary
  const months = [
    'DATE_FORMAT(CURDATE(), "%Y-%m")',
    'DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), "%Y-%m")',
    'DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 2 MONTH), "%Y-%m")',
  ];
  const salaries = [
    { staffId: 1, basic: 35000, hra: 7000, transport: 2500, medical: 1500, pf: 4200, tax: 1800, other: 500, net: 39500 },
    { staffId: 2, basic: 18000, hra: 3600, transport: 1500, medical: 1000, pf: 2160, tax: 500, other: 200, net: 21240 },
    { staffId: 3, basic: 22000, hra: 4400, transport: 2000, medical: 1000, pf: 2640, tax: 800, other: 300, net: 25660 },
    { staffId: 4, basic: 16000, hra: 3200, transport: 1500, medical: 800, pf: 1920, tax: 400, other: 200, net: 18980 },
  ];
  for (const s of salaries) {
    for (let m = 0; m < months.length; m++) {
      const payDate = m === 0 ? 'NULL' : `DATE_SUB(CURDATE(), INTERVAL ${m} MONTH)`;
      const payStatus = m === 0 ? 'Pending' : 'Paid';
      try {
        await q(`INSERT IGNORE INTO staff_salary (staff_id, month, basic_salary, hra, transport_allowance, medical_allowance, pf_deduction, tax_deduction, other_deductions, net_salary, payment_date, payment_status)
          VALUES (${s.staffId}, ${months[m]}, ${s.basic}, ${s.hra}, ${s.transport}, ${s.medical}, ${s.pf}, ${s.tax}, ${s.other}, ${s.net}, ${payDate}, '${payStatus}')`);
      } catch(e) {}
    }
  }
  console.log('Seeded staff_salary');

  // 6. Update hospital_staff
  await q(`UPDATE hospital_staff SET joining_date = '2024-03-15', designation = 'Head Nurse', casual_leave_balance = 11, sick_leave_balance = 10, emergency_leave_balance = 5 WHERE id = 1`);
  await q(`UPDATE hospital_staff SET joining_date = '2024-06-01', designation = 'Housekeeping Staff', casual_leave_balance = 12, sick_leave_balance = 8, emergency_leave_balance = 3 WHERE id = 2`);
  await q(`UPDATE hospital_staff SET joining_date = '2024-01-10', designation = 'Senior Security Guard', casual_leave_balance = 11, sick_leave_balance = 10, emergency_leave_balance = 4 WHERE id = 3`);
  await q(`UPDATE hospital_staff SET joining_date = '2024-08-20', designation = 'Ward Attendant', casual_leave_balance = 12, sick_leave_balance = 8, emergency_leave_balance = 5 WHERE id = 4`);
  console.log('Updated hospital_staff details');

  // 7. Notifications
  const notifs = [
    [13, 'Shift Updated', 'Your shift for tomorrow has been updated to Morning Shift in Emergency Ward.', 'shift', 0],
    [13, 'Leave Approved', 'Your casual leave request has been approved by Admin.', 'leave', 1],
    [13, 'New Task Assigned', 'You have been assigned a new patient care task in Ward A.', 'task', 0],
    [13, 'Hospital Announcement', 'All staff members are requested to attend the monthly meeting on Friday at 4 PM.', 'announcement', 0],
    [14, 'Attendance Reminder', 'Please remember to check in before your shift starts.', 'attendance', 0],
    [14, 'Emergency Leave Approved', 'Your emergency leave has been approved. Take care.', 'leave', 1],
    [14, 'Hospital Announcement', 'New cleaning protocol for OT Complex effective from next week.', 'announcement', 0],
    [15, 'Night Shift Alert', 'Your night shift starts at 8:00 PM today. Report to Main Gate.', 'shift', 0],
    [15, 'Leave Approved', 'Your casual leave request has been approved.', 'leave', 1],
    [16, 'Task Update', 'Patient Mr. Sharma has been moved from Ward B to Ward C.', 'task', 0],
    [16, 'Sick Leave Approved', 'Your sick leave has been approved. Get well soon.', 'leave', 1],
    [16, 'Hospital Announcement', 'All staff attend the monthly meeting on Friday at 4 PM.', 'announcement', 0],
  ];
  for (const n of notifs) {
    try {
      await q(`INSERT INTO notifications (user_id, title, message, type, is_read) VALUES (?, ?, ?, ?, ?)`, n);
    } catch(e) {}
  }
  console.log('Seeded notifications');

  // 8. Additional tasks
  const tasks = [
    [1, 'Ward A Morning Vitals Check', 'Patient Care', 'High', 'Check BP, temperature, O2 levels for all Ward A patients', 'In Progress'],
    [1, 'Medication Administration - Bed 12', 'Patient Care', 'Urgent', 'Administer prescribed IV antibiotics to patient in Bed 12', 'Pending'],
    [1, 'Patient Discharge Documentation', 'General Duty', 'Medium', 'Prepare discharge paperwork for 3 patients in Ward B', 'Pending'],
    [2, 'OT Deep Cleaning', 'Sanitization', 'Urgent', 'Deep cleaning of Operation Theatre 2 before next surgery at 2 PM', 'In Progress'],
    [2, 'Ward B Floor Mopping', 'Sanitization', 'Medium', 'Complete floor mopping of Ward B corridors and rooms', 'Pending'],
    [3, 'Main Gate Night Patrol', 'Security & Access', 'High', 'Patrol main gate area every hour and log all vehicle entries', 'Pending'],
    [3, 'CCTV Monitoring Log', 'Security & Access', 'Medium', 'Monitor CCTV feeds and log any unusual activity', 'In Progress'],
    [4, 'Equipment Supply to Ward C', 'Equipment Supply', 'Medium', 'Deliver fresh bed linens and pillows to Ward C', 'Pending'],
    [4, 'Patient Transport - ICU to Ward A', 'Patient Transport', 'Urgent', 'Transport recovering patient from ICU to Ward A Bed 3', 'Pending'],
  ];
  for (const t of tasks) {
    try {
      await q(`INSERT INTO staff_tasks (staff_id, title, category, priority, description, due_date, status) VALUES (?, ?, ?, ?, ?, CURDATE(), ?)`, t);
    } catch(e) {}
  }
  console.log('Seeded additional tasks');

  // Verify
  for (const table of ['staff_attendance', 'staff_schedules', 'staff_leaves', 'staff_salary', 'notifications']) {
    const [rows] = await q('SELECT COUNT(*) as count FROM ' + table);
    console.log(`${table}: ${rows[0].count} rows`);
  }
  
  console.log('\n✅ All staff portal tables created and seeded successfully!');
  process.exit(0);
}

run().catch(e => { console.error(e); process.exit(1); });
