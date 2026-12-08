const path = require('path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const { hashPassword } = require('../src/utils/auth');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

async function main() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'hospital_db',
    port: Number.parseInt(process.env.DB_PORT || '3306', 10),
  });

  try {
    console.log('1. Updating rbac_users role ENUM to include Staff...');
    await connection.query("ALTER TABLE rbac_users MODIFY COLUMN role ENUM('Admin', 'Doctor', 'Patient', 'Staff') NOT NULL");

    console.log('2. Updating hospital_staff columns...');
    const [cols] = await connection.query('DESCRIBE hospital_staff');
    const colNames = cols.map((c) => c.Field);

    if (!colNames.includes('department_id')) {
      await connection.query('ALTER TABLE hospital_staff ADD COLUMN department_id INT NULL AFTER role');
    }
    if (!colNames.includes('shift')) {
      await connection.query("ALTER TABLE hospital_staff ADD COLUMN shift VARCHAR(60) NULL DEFAULT 'Morning (08:00 - 16:00)' AFTER phone");
    }
    if (!colNames.includes('assigned_area')) {
      await connection.query("ALTER TABLE hospital_staff ADD COLUMN assigned_area VARCHAR(120) NULL DEFAULT 'General Hospital Ward' AFTER shift");
    }

    console.log('3. Creating staff_tasks table...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS staff_tasks (
        id INT AUTO_INCREMENT PRIMARY KEY,
        staff_id INT NOT NULL,
        title VARCHAR(180) NOT NULL,
        category VARCHAR(80) NOT NULL,
        priority ENUM('Low', 'Medium', 'High', 'Urgent') NOT NULL DEFAULT 'Medium',
        description TEXT NULL,
        due_date DATE NULL,
        status ENUM('Pending', 'In Progress', 'Completed') NOT NULL DEFAULT 'Pending',
        completion_notes TEXT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_staff_tasks_staff FOREIGN KEY (staff_id) REFERENCES hospital_staff(id) ON DELETE CASCADE
      )
    `);

    const staffMembers = [
      {
        name: 'Sister Mary Fernandes',
        role: 'Nurse',
        department_id: 3, // Pediatrics / ICU
        email: 'nurse@hospital.com',
        phone: '9876510001',
        shift: 'Morning (08:00 - 16:00)',
        assigned_area: 'Pediatric & ICU Ward Block-C',
        tasks: [
          { title: 'Morning Patient Vitals & Medication', category: 'Patient Care', priority: 'Urgent', desc: 'Administer 9:00 AM IV fluids and check vitals for Beds 1-8.' },
          { title: 'Pediatric Vaccination Inventory Check', category: 'Inventory', priority: 'Medium', desc: 'Inspect cold-storage vaccine vials and log batch numbers.' },
        ],
      },
      {
        name: 'Ramesh Kumar',
        role: 'Cleaning Staff',
        department_id: 4, // Radiology / General
        email: 'cleaning@hospital.com',
        phone: '9876510002',
        shift: 'Morning (06:00 - 14:00)',
        assigned_area: 'Emergency & General Ward Corridors',
        tasks: [
          { title: 'Operation Theatre Deep Sanitization', category: 'Sanitization', priority: 'Urgent', desc: 'Disinfect OT-1 and OT-2 after scheduled morning surgeries.' },
          { title: 'Bio-Hazard Waste Disposal', category: 'Waste Disposal', priority: 'High', desc: 'Safely collect red and yellow bin waste for authorized pickup.' },
        ],
      },
      {
        name: 'Vikram Rathore',
        role: 'Security Guard',
        department_id: 1, // Cardiology / Ground
        email: 'security@hospital.com',
        phone: '9876510003',
        shift: 'Night (22:00 - 06:00)',
        assigned_area: 'Main Gate & Emergency Entry Checkpoint',
        tasks: [
          { title: 'Night Shift Visitor Screening', category: 'Security & Access', priority: 'High', desc: 'Enforce single attendant pass policy after 9:00 PM.' },
          { title: 'Ambulance Bay Access Patrol', category: 'Patrol', priority: 'Urgent', desc: 'Ensure emergency vehicle lane remains clear 24/7.' },
        ],
      },
      {
        name: 'Suresh Yadav',
        role: 'Ward Boy',
        department_id: 2, // Orthopedics / General
        email: 'wardboy@hospital.com',
        phone: '9876510004',
        shift: 'Evening (14:00 - 22:00)',
        assigned_area: 'Inpatient Ward & Orthopedic Recovery',
        tasks: [
          { title: 'Patient Wheelchair Transfer to X-Ray', category: 'Patient Transport', priority: 'Medium', desc: 'Safely escort post-op orthopedic patients for evening imaging.' },
          { title: 'Oxygen Cylinder Refill & Delivery', category: 'Equipment Supply', priority: 'Urgent', desc: 'Deliver 4 backup oxygen cylinders to Emergency Ward.' },
        ],
      },
    ];

    const defaultStaffPasswordHash = await hashPassword('Staff@123');

    console.log('4. Seeding staff records & user logins...');
    for (const s of staffMembers) {
      // 1. Check or insert in hospital_staff
      const [existingStaff] = await connection.query('SELECT id FROM hospital_staff WHERE email = ?', [s.email]);
      let staffId = existingStaff[0]?.id;
      if (staffId) {
        await connection.query(
          'UPDATE hospital_staff SET name = ?, role = ?, department_id = ?, phone = ?, shift = ?, assigned_area = ?, status = ? WHERE id = ?',
          [s.name, s.role, s.department_id, s.phone, s.shift, s.assigned_area, 'Active', staffId]
        );
      } else {
        const [insertResult] = await connection.query(
          'INSERT INTO hospital_staff (staff_code, name, role, department_id, email, phone, shift, assigned_area, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [null, s.name, s.role, s.department_id, s.email, s.phone, s.shift, s.assigned_area, 'Active']
        );
        staffId = insertResult.insertId;
        const code = `STF-${String(staffId).padStart(4, '0')}`;
        await connection.query('UPDATE hospital_staff SET staff_code = ? WHERE id = ?', [code, staffId]);
      }

      // 2. Check or insert in rbac_users
      const [existingUser] = await connection.query('SELECT id FROM rbac_users WHERE email = ?', [s.email]);
      if (existingUser.length) {
        await connection.query(
          "UPDATE rbac_users SET role = 'Staff', full_name = ?, password_hash = ?, mobile = ?, email_verified = 1 WHERE id = ?",
          [s.name, defaultStaffPasswordHash, s.phone, existingUser[0].id]
        );
      } else {
        const [userResult] = await connection.query(
          `INSERT INTO rbac_users (user_code, role, full_name, email, password_hash, mobile, email_verified)
           VALUES (?, 'Staff', ?, ?, ?, ?, 1)`,
          [null, s.name, s.email, defaultStaffPasswordHash, s.phone]
        );
        const code = `STF-U-${String(userResult.insertId).padStart(5, '0')}`;
        await connection.query('UPDATE rbac_users SET user_code = ? WHERE id = ?', [code, userResult.insertId]);
      }

      // 3. Insert sample tasks if empty
      const [existingTasks] = await connection.query('SELECT id FROM staff_tasks WHERE staff_id = ?', [staffId]);
      if (!existingTasks.length) {
        for (const t of s.tasks) {
          await connection.query(
            `INSERT INTO staff_tasks (staff_id, title, category, priority, description, due_date, status)
             VALUES (?, ?, ?, ?, ?, CURDATE(), 'Pending')`,
            [staffId, t.title, t.category, t.priority, t.desc]
          );
        }
      }
      console.log(`✓ Staff configured: ${s.name} (${s.role}) - ${s.email}`);
    }

    console.log('Staff setup and seeding completed successfully!');
  } finally {
    await connection.end();
  }
}

main().catch((err) => {
  console.error('Failed to setup staff:', err);
  process.exitCode = 1;
});
