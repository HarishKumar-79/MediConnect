USE hospital_db;

INSERT INTO departments (name, description, head_name, phone) VALUES
('Cardiology', 'Heart and cardiovascular care', 'Dr. Rajesh Kumar', '+91-9876543210'),
('Orthopedics', 'Bone, joint, and muscle treatment', 'Dr. Anil Verma', '+91-9988776655'),
('Pediatrics', 'Child health and vaccination services', 'Dr. Sunita Reddy', '+91-9123456780'),
('Radiology', 'Imaging, scans, and diagnostics', 'Dr. Kiran Patel', '+91-9871234560'),
('Neurology', 'Brain and nervous system treatment', 'Dr. Meera Sharma', '+91-9012345678');

INSERT INTO patients (name, dob, gender, blood_group, phone, email, address) VALUES
('Ravi Kumar', '1998-03-15', 'Male', 'O+', '9876543210', 'ravikumar1@gmail.com', 'Hyderabad'),
('Sita Devi', '1975-07-22', 'Female', 'AB-', '6580451733', 'sitadevi25@gmail.com', 'Warangal'),
('Anil Sharma', '1996-01-10', 'Male', 'B-', '7954802345', 'anilsharma9@gmail.com', 'Vijayawada'),
('Sunita Reddy', '2003-09-05', 'Female', 'A-', '9653410741', 'sunita22@gmail.com', 'Secunderabad'),
('Vikram Singh', '2004-12-01', 'Male', 'O-', '9753124680', 'vikramsingh@gmail.com', 'Guntur');

INSERT INTO doctors (name, specialization, department_id, phone, email, experience, status) VALUES
('Dr. Rajendra', 'Neurologist', 5, '9876545678', 'rajendra@hospital.com', 19, 'active'),
('Dr. Ram Mohan', 'Cardiologist', 1, '9955321876', 'rammohan@hospital.com', 12, 'active'),
('Dr. Kumari', 'Orthopedic Surgeon', 2, '7470135678', 'kumari@hospital.com', 5, 'active'),
('Dr. Ajay', 'Radiologist', 4, '4567890123', 'ajay@hospital.com', 2, 'inactive'),
('Dr. Helena', 'Pediatrician', 3, '6543789012', 'helena@hospital.com', 5, 'active');

INSERT INTO appointments (patient_id, doctor_id, appt_date, appt_time, reason, status, notes) VALUES
(1, 2, '2026-04-08', '14:30:00', 'Fever and chest discomfort', 'Scheduled', 'Needs blood pressure review'),
(2, 1, '2026-05-08', '08:00:00', 'Headache and dizziness', 'Scheduled', 'Follow-up after CT scan'),
(3, 2, '2026-06-08', '11:30:00', 'Chest pain', 'Completed', 'ECG completed'),
(4, 4, '2026-04-08', '21:30:00', 'Body pain and fatigue', 'Cancelled', 'Patient requested reschedule'),
(5, 3, '2026-07-08', '09:30:00', 'Back pain', 'Scheduled', 'Review spinal X-ray');

INSERT INTO billing (patient_id, appointment_id, description, amount, status, payment_date) VALUES
(1, 1, 'Consultation fee', 2500.00, 'Paid', '2026-04-08'),
(2, 2, 'Blood test', 1500.50, 'Pending', NULL),
(3, 3, 'ECG and consultation', 3200.75, 'Paid', '2026-04-08'),
(4, 4, 'MRI scan booking', 4500.00, 'Cancelled', NULL),
(5, 5, 'Orthopedic consultation', 5000.00, 'Paid', '2026-04-08');

UPDATE departments
SET department_code = CONCAT('DEP-', LPAD(id, 4, '0'));

UPDATE departments
SET incharge_id = CONCAT('INC-', LPAD(id, 4, '0'));

UPDATE doctors
SET doctor_code = CONCAT('DOC-', LPAD(id, 4, '0'));

UPDATE billing
SET transaction_id = CONCAT('TXN-', LPAD(id, 6, '0'));
