USE hospital_db;

ALTER TABLE appointments
  MODIFY doctor_id INT NULL,
  MODIFY appt_date DATE NULL,
  MODIFY appt_time TIME NULL,
  MODIFY status ENUM('Requested', 'Scheduled', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Requested',
  ADD COLUMN requester_name VARCHAR(120) NULL AFTER patient_id;
