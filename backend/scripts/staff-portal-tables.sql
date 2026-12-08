-- ============================================================
-- Staff Employee Portal - Database Tables & Seed Data
-- ============================================================

-- 1. Staff Attendance table
CREATE TABLE IF NOT EXISTS staff_attendance (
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
);

-- 2. Staff Schedules table
CREATE TABLE IF NOT EXISTS staff_schedules (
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
);

-- 3. Staff Leave Requests table
CREATE TABLE IF NOT EXISTS staff_leaves (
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
);

-- 4. Staff Salary / Payslips table
CREATE TABLE IF NOT EXISTS staff_salary (
  id INT AUTO_INCREMENT PRIMARY KEY,
  staff_id INT NOT NULL,
  month VARCHAR(7) NOT NULL COMMENT 'YYYY-MM format',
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
);

-- 5. Add leave balance columns to hospital_staff if not exist
ALTER TABLE hospital_staff 
  ADD COLUMN IF NOT EXISTS casual_leave_balance INT DEFAULT 12,
  ADD COLUMN IF NOT EXISTS sick_leave_balance INT DEFAULT 10,
  ADD COLUMN IF NOT EXISTS emergency_leave_balance INT DEFAULT 5,
  ADD COLUMN IF NOT EXISTS joining_date DATE DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS designation VARCHAR(100) DEFAULT NULL;

-- ============================================================
-- Seed Data
-- ============================================================

-- Seed Staff Attendance (last 30 days for all 4 staff members)
INSERT IGNORE INTO staff_attendance (staff_id, user_id, attendance_date, check_in_time, check_out_time, working_hours, status) VALUES
-- Sister Mary Fernandes (staff_id=1, user_id=13) - Nurse
(1, 13, CURDATE(), CONCAT(CURDATE(), ' 08:55:00'), NULL, 0, 'Present'),
(1, 13, DATE_SUB(CURDATE(), INTERVAL 1 DAY), CONCAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), ' 08:50:00'), CONCAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), ' 17:05:00'), 8.25, 'Present'),
(1, 13, DATE_SUB(CURDATE(), INTERVAL 2 DAY), CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), ' 09:00:00'), CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), ' 17:00:00'), 8.00, 'Present'),
(1, 13, DATE_SUB(CURDATE(), INTERVAL 3 DAY), NULL, NULL, 0, 'Leave'),
(1, 13, DATE_SUB(CURDATE(), INTERVAL 4 DAY), CONCAT(DATE_SUB(CURDATE(), INTERVAL 4 DAY), ' 08:45:00'), CONCAT(DATE_SUB(CURDATE(), INTERVAL 4 DAY), ' 17:10:00'), 8.42, 'Present'),
(1, 13, DATE_SUB(CURDATE(), INTERVAL 5 DAY), CONCAT(DATE_SUB(CURDATE(), INTERVAL 5 DAY), ' 09:05:00'), CONCAT(DATE_SUB(CURDATE(), INTERVAL 5 DAY), ' 17:00:00'), 7.92, 'Present'),
(1, 13, DATE_SUB(CURDATE(), INTERVAL 6 DAY), NULL, NULL, 0, 'Absent'),
(1, 13, DATE_SUB(CURDATE(), INTERVAL 7 DAY), CONCAT(DATE_SUB(CURDATE(), INTERVAL 7 DAY), ' 08:50:00'), CONCAT(DATE_SUB(CURDATE(), INTERVAL 7 DAY), ' 17:00:00'), 8.17, 'Present'),
-- Ramesh Kumar (staff_id=2, user_id=14) - Cleaning Staff
(2, 14, CURDATE(), CONCAT(CURDATE(), ' 07:00:00'), NULL, 0, 'Present'),
(2, 14, DATE_SUB(CURDATE(), INTERVAL 1 DAY), CONCAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), ' 07:05:00'), CONCAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), ' 15:00:00'), 7.92, 'Present'),
(2, 14, DATE_SUB(CURDATE(), INTERVAL 2 DAY), CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), ' 06:55:00'), CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), ' 15:05:00'), 8.17, 'Present'),
(2, 14, DATE_SUB(CURDATE(), INTERVAL 3 DAY), CONCAT(DATE_SUB(CURDATE(), INTERVAL 3 DAY), ' 07:00:00'), CONCAT(DATE_SUB(CURDATE(), INTERVAL 3 DAY), ' 15:00:00'), 8.00, 'Present'),
(2, 14, DATE_SUB(CURDATE(), INTERVAL 4 DAY), NULL, NULL, 0, 'Absent'),
(2, 14, DATE_SUB(CURDATE(), INTERVAL 5 DAY), CONCAT(DATE_SUB(CURDATE(), INTERVAL 5 DAY), ' 07:10:00'), CONCAT(DATE_SUB(CURDATE(), INTERVAL 5 DAY), ' 15:00:00'), 7.83, 'Present'),
-- Vikram Rathore (staff_id=3, user_id=15) - Security Guard
(3, 15, CURDATE(), CONCAT(CURDATE(), ' 20:00:00'), NULL, 0, 'Present'),
(3, 15, DATE_SUB(CURDATE(), INTERVAL 1 DAY), CONCAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), ' 20:00:00'), CONCAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY)+INTERVAL 1 DAY, ' 06:00:00'), 10.00, 'Present'),
(3, 15, DATE_SUB(CURDATE(), INTERVAL 2 DAY), CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), ' 20:05:00'), CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY)+INTERVAL 1 DAY, ' 06:00:00'), 9.92, 'Present'),
(3, 15, DATE_SUB(CURDATE(), INTERVAL 3 DAY), NULL, NULL, 0, 'Leave'),
-- Suresh Yadav (staff_id=4, user_id=16) - Ward Boy
(4, 16, CURDATE(), CONCAT(CURDATE(), ' 09:00:00'), NULL, 0, 'Present'),
(4, 16, DATE_SUB(CURDATE(), INTERVAL 1 DAY), CONCAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), ' 09:05:00'), CONCAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), ' 17:00:00'), 7.92, 'Present'),
(4, 16, DATE_SUB(CURDATE(), INTERVAL 2 DAY), CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), ' 09:00:00'), CONCAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), ' 17:05:00'), 8.08, 'Present'),
(4, 16, DATE_SUB(CURDATE(), INTERVAL 3 DAY), CONCAT(DATE_SUB(CURDATE(), INTERVAL 3 DAY), ' 08:55:00'), CONCAT(DATE_SUB(CURDATE(), INTERVAL 3 DAY), ' 17:00:00'), 8.08, 'Present');

-- Seed Staff Schedules (next 7 days for all staff)
INSERT IGNORE INTO staff_schedules (staff_id, schedule_date, shift_name, shift_start, shift_end, department, assigned_area, is_day_off) VALUES
-- Nurse schedules
(1, CURDATE(), 'Morning Shift', '09:00:00', '17:00:00', 'Emergency', 'Emergency Ward', 0),
(1, DATE_ADD(CURDATE(), INTERVAL 1 DAY), 'Morning Shift', '09:00:00', '17:00:00', 'Emergency', 'Emergency Ward', 0),
(1, DATE_ADD(CURDATE(), INTERVAL 2 DAY), 'Morning Shift', '09:00:00', '17:00:00', 'ICU', 'ICU Ward 2', 0),
(1, DATE_ADD(CURDATE(), INTERVAL 3 DAY), 'Day Off', '00:00:00', '00:00:00', NULL, NULL, 1),
(1, DATE_ADD(CURDATE(), INTERVAL 4 DAY), 'Morning Shift', '09:00:00', '17:00:00', 'General Ward', 'Ward A', 0),
(1, DATE_ADD(CURDATE(), INTERVAL 5 DAY), 'Morning Shift', '09:00:00', '17:00:00', 'General Ward', 'Ward A', 0),
(1, DATE_ADD(CURDATE(), INTERVAL 6 DAY), 'Day Off', '00:00:00', '00:00:00', NULL, NULL, 1),
-- Cleaning Staff schedules
(2, CURDATE(), 'Early Shift', '07:00:00', '15:00:00', 'Housekeeping', 'All Floors', 0),
(2, DATE_ADD(CURDATE(), INTERVAL 1 DAY), 'Early Shift', '07:00:00', '15:00:00', 'Housekeeping', 'All Floors', 0),
(2, DATE_ADD(CURDATE(), INTERVAL 2 DAY), 'Day Off', '00:00:00', '00:00:00', NULL, NULL, 1),
(2, DATE_ADD(CURDATE(), INTERVAL 3 DAY), 'Early Shift', '07:00:00', '15:00:00', 'Housekeeping', 'OT Complex', 0),
(2, DATE_ADD(CURDATE(), INTERVAL 4 DAY), 'Early Shift', '07:00:00', '15:00:00', 'Housekeeping', 'All Floors', 0),
(2, DATE_ADD(CURDATE(), INTERVAL 5 DAY), 'Early Shift', '07:00:00', '15:00:00', 'Housekeeping', 'All Floors', 0),
(2, DATE_ADD(CURDATE(), INTERVAL 6 DAY), 'Day Off', '00:00:00', '00:00:00', NULL, NULL, 1),
-- Security Guard schedules (night shift)
(3, CURDATE(), 'Night Shift', '20:00:00', '06:00:00', 'Security', 'Main Gate & Parking', 0),
(3, DATE_ADD(CURDATE(), INTERVAL 1 DAY), 'Night Shift', '20:00:00', '06:00:00', 'Security', 'Main Gate & Parking', 0),
(3, DATE_ADD(CURDATE(), INTERVAL 2 DAY), 'Night Shift', '20:00:00', '06:00:00', 'Security', 'Emergency Entrance', 0),
(3, DATE_ADD(CURDATE(), INTERVAL 3 DAY), 'Day Off', '00:00:00', '00:00:00', NULL, NULL, 1),
(3, DATE_ADD(CURDATE(), INTERVAL 4 DAY), 'Day Off', '00:00:00', '00:00:00', NULL, NULL, 1),
(3, DATE_ADD(CURDATE(), INTERVAL 5 DAY), 'Night Shift', '20:00:00', '06:00:00', 'Security', 'Main Gate & Parking', 0),
(3, DATE_ADD(CURDATE(), INTERVAL 6 DAY), 'Night Shift', '20:00:00', '06:00:00', 'Security', 'Main Gate & Parking', 0),
-- Ward Boy schedules
(4, CURDATE(), 'Morning Shift', '09:00:00', '17:00:00', 'General Ward', 'Ward B & C', 0),
(4, DATE_ADD(CURDATE(), INTERVAL 1 DAY), 'Morning Shift', '09:00:00', '17:00:00', 'General Ward', 'Ward B & C', 0),
(4, DATE_ADD(CURDATE(), INTERVAL 2 DAY), 'Afternoon Shift', '14:00:00', '22:00:00', 'Emergency', 'Emergency Ward', 0),
(4, DATE_ADD(CURDATE(), INTERVAL 3 DAY), 'Morning Shift', '09:00:00', '17:00:00', 'General Ward', 'Ward A', 0),
(4, DATE_ADD(CURDATE(), INTERVAL 4 DAY), 'Day Off', '00:00:00', '00:00:00', NULL, NULL, 1),
(4, DATE_ADD(CURDATE(), INTERVAL 5 DAY), 'Morning Shift', '09:00:00', '17:00:00', 'General Ward', 'Ward B & C', 0),
(4, DATE_ADD(CURDATE(), INTERVAL 6 DAY), 'Morning Shift', '09:00:00', '17:00:00', 'ICU', 'ICU Ward 1', 0);

-- Seed Staff Leaves
INSERT IGNORE INTO staff_leaves (staff_id, user_id, leave_type, start_date, end_date, total_days, reason, status, admin_remarks) VALUES
(1, 13, 'Casual', DATE_SUB(CURDATE(), INTERVAL 3 DAY), DATE_SUB(CURDATE(), INTERVAL 3 DAY), 1, 'Personal work at home', 'Approved', 'Approved. Cover arranged.'),
(1, 13, 'Sick', DATE_ADD(CURDATE(), INTERVAL 10 DAY), DATE_ADD(CURDATE(), INTERVAL 11 DAY), 2, 'Medical checkup and follow-up', 'Pending', NULL),
(2, 14, 'Emergency', DATE_SUB(CURDATE(), INTERVAL 10 DAY), DATE_SUB(CURDATE(), INTERVAL 9 DAY), 2, 'Family emergency', 'Approved', 'Approved. Rest well.'),
(3, 15, 'Casual', DATE_SUB(CURDATE(), INTERVAL 3 DAY), DATE_SUB(CURDATE(), INTERVAL 3 DAY), 1, 'Personal work', 'Approved', 'Approved.'),
(4, 16, 'Sick', DATE_SUB(CURDATE(), INTERVAL 15 DAY), DATE_SUB(CURDATE(), INTERVAL 14 DAY), 2, 'Fever and cold', 'Approved', 'Get well soon.'),
(4, 16, 'Casual', DATE_ADD(CURDATE(), INTERVAL 5 DAY), DATE_ADD(CURDATE(), INTERVAL 5 DAY), 1, 'Village visit', 'Pending', NULL);

-- Seed Staff Salary
INSERT IGNORE INTO staff_salary (staff_id, month, basic_salary, hra, transport_allowance, medical_allowance, pf_deduction, tax_deduction, other_deductions, net_salary, payment_date, payment_status) VALUES
-- Sister Mary Fernandes - Nurse
(1, DATE_FORMAT(CURDATE(), '%Y-%m'), 35000, 7000, 2500, 1500, 4200, 1800, 500, 39500, NULL, 'Pending'),
(1, DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m'), 35000, 7000, 2500, 1500, 4200, 1800, 500, 39500, DATE_SUB(CURDATE(), INTERVAL 1 MONTH), 'Paid'),
(1, DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 2 MONTH), '%Y-%m'), 35000, 7000, 2500, 1500, 4200, 1800, 500, 39500, DATE_SUB(CURDATE(), INTERVAL 2 MONTH), 'Paid'),
-- Ramesh Kumar - Cleaning Staff
(2, DATE_FORMAT(CURDATE(), '%Y-%m'), 18000, 3600, 1500, 1000, 2160, 500, 200, 21240, NULL, 'Pending'),
(2, DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m'), 18000, 3600, 1500, 1000, 2160, 500, 200, 21240, DATE_SUB(CURDATE(), INTERVAL 1 MONTH), 'Paid'),
(2, DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 2 MONTH), '%Y-%m'), 18000, 3600, 1500, 1000, 2160, 500, 200, 21240, DATE_SUB(CURDATE(), INTERVAL 2 MONTH), 'Paid'),
-- Vikram Rathore - Security Guard
(3, DATE_FORMAT(CURDATE(), '%Y-%m'), 22000, 4400, 2000, 1000, 2640, 800, 300, 25660, NULL, 'Pending'),
(3, DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m'), 22000, 4400, 2000, 1000, 2640, 800, 300, 25660, DATE_SUB(CURDATE(), INTERVAL 1 MONTH), 'Paid'),
(3, DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 2 MONTH), '%Y-%m'), 22000, 4400, 2000, 1000, 2640, 800, 300, 25660, DATE_SUB(CURDATE(), INTERVAL 2 MONTH), 'Paid'),
-- Suresh Yadav - Ward Boy
(4, DATE_FORMAT(CURDATE(), '%Y-%m'), 16000, 3200, 1500, 800, 1920, 400, 200, 18980, NULL, 'Pending'),
(4, DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m'), 16000, 3200, 1500, 800, 1920, 400, 200, 18980, DATE_SUB(CURDATE(), INTERVAL 1 MONTH), 'Paid'),
(4, DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 2 MONTH), '%Y-%m'), 16000, 3200, 1500, 800, 1920, 400, 200, 18980, DATE_SUB(CURDATE(), INTERVAL 2 MONTH), 'Paid');

-- Update hospital_staff with more details
UPDATE hospital_staff SET joining_date = '2024-03-15', designation = 'Head Nurse', casual_leave_balance = 11, sick_leave_balance = 10, emergency_leave_balance = 5 WHERE id = 1;
UPDATE hospital_staff SET joining_date = '2024-06-01', designation = 'Housekeeping Staff', casual_leave_balance = 12, sick_leave_balance = 8, emergency_leave_balance = 3 WHERE id = 2;
UPDATE hospital_staff SET joining_date = '2024-01-10', designation = 'Senior Security Guard', casual_leave_balance = 11, sick_leave_balance = 10, emergency_leave_balance = 4 WHERE id = 3;
UPDATE hospital_staff SET joining_date = '2024-08-20', designation = 'Ward Attendant', casual_leave_balance = 12, sick_leave_balance = 8, emergency_leave_balance = 5 WHERE id = 4;

-- Seed some notifications for staff
INSERT INTO notifications (user_id, title, message, type, is_read) VALUES
(13, 'Shift Updated', 'Your shift for tomorrow has been updated to Morning Shift (09:00 - 17:00) in Emergency Ward.', 'shift', 0),
(13, 'Leave Approved', 'Your casual leave request for 3 days ago has been approved by Admin.', 'leave', 1),
(13, 'New Task Assigned', 'You have been assigned a new patient care task in Ward A.', 'task', 0),
(13, 'Hospital Announcement', 'All staff members are requested to attend the monthly meeting on Friday at 4 PM.', 'announcement', 0),
(14, 'Attendance Reminder', 'Please remember to check in before your shift starts.', 'attendance', 0),
(14, 'Emergency Leave Approved', 'Your emergency leave has been approved. Take care.', 'leave', 1),
(14, 'Hospital Announcement', 'New cleaning protocol for OT Complex effective from next week.', 'announcement', 0),
(15, 'Night Shift Alert', 'Your night shift starts at 8:00 PM today. Please report to Main Gate.', 'shift', 0),
(15, 'Leave Approved', 'Your casual leave request has been approved.', 'leave', 1),
(16, 'Task Update', 'Patient Mr. Sharma has been moved from Ward B to Ward C.', 'task', 0),
(16, 'Sick Leave Approved', 'Your sick leave has been approved. Get well soon.', 'leave', 1),
(16, 'Hospital Announcement', 'All staff members are requested to attend the monthly meeting on Friday at 4 PM.', 'announcement', 0);

-- Add more staff tasks for demo
INSERT IGNORE INTO staff_tasks (staff_id, title, category, priority, description, due_date, status, completion_notes) VALUES
(1, 'Ward A Morning Vitals Check', 'Patient Care', 'High', 'Check blood pressure, temperature, and oxygen levels for all Ward A patients', CURDATE(), 'In Progress', NULL),
(1, 'Medication Administration - Bed 12', 'Patient Care', 'Urgent', 'Administer prescribed IV antibiotics to patient in Bed 12', CURDATE(), 'Pending', NULL),
(1, 'Patient Discharge Documentation', 'General Duty', 'Medium', 'Prepare discharge paperwork for 3 patients in Ward B', CURDATE(), 'Pending', NULL),
(1, 'Evening Vitals Round', 'Patient Care', 'High', 'Evening vitals check for ICU patients', CURDATE(), 'Pending', NULL),
(2, 'OT Deep Cleaning', 'Sanitization', 'Urgent', 'Complete deep cleaning of Operation Theatre 2 before next surgery at 2 PM', CURDATE(), 'In Progress', NULL),
(2, 'Ward B Floor Mopping', 'Sanitization', 'Medium', 'Complete floor mopping of Ward B corridors and rooms', CURDATE(), 'Pending', NULL),
(2, 'Bio-Waste Collection - Floor 2', 'Bio-Waste', 'High', 'Collect and dispose bio-medical waste from Floor 2 bins', CURDATE(), 'Completed', 'All bio-waste collected and sent to disposal unit.'),
(3, 'Main Gate Night Patrol', 'Security & Access', 'High', 'Patrol main gate area every hour and log all vehicle entries', CURDATE(), 'Pending', NULL),
(3, 'CCTV Monitoring Log', 'Security & Access', 'Medium', 'Monitor CCTV feeds and log any unusual activity', CURDATE(), 'In Progress', NULL),
(3, 'Emergency Exit Check', 'Security & Access', 'High', 'Verify all emergency exits are unobstructed and properly lit', CURDATE(), 'Completed', 'All exits clear and lights functional.'),
(4, 'Patient Transport - Bed 8 to X-Ray', 'Patient Transport', 'High', 'Transport patient from Ward B Bed 8 to X-Ray department', CURDATE(), 'Completed', 'Patient transported safely. X-Ray completed.'),
(4, 'Equipment Supply to Ward C', 'Equipment Supply', 'Medium', 'Deliver fresh bed linens and pillows to Ward C', CURDATE(), 'Pending', NULL),
(4, 'Patient Transport - ICU to Ward A', 'Patient Transport', 'Urgent', 'Transport recovering patient from ICU to Ward A Bed 3', CURDATE(), 'Pending', NULL);

SELECT 'Staff Employee Portal tables and seed data created successfully!' AS result;
