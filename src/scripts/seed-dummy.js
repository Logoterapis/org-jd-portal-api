require('dotenv').config({ quiet: true });

const { pool } = require('../db/pool');
const { hashPassword } = require('../utils/password');

const positions = [
  ['POS-001', null, 'Chief Executive Officer', 'Executive Office', 'EXE-CEO', 'E5'],
  ['POS-002', 'POS-001', 'Chief People Officer', 'Human Resources', 'HR-CPO', 'E4'],
  ['POS-003', 'POS-001', 'Chief Financial Officer', 'Finance', 'FIN-CFO', 'E4'],
  ['POS-004', 'POS-001', 'Chief Operating Officer', 'Operations', 'OPS-COO', 'E4'],
  ['POS-005', 'POS-001', 'Chief Technology Officer', 'Information Technology', 'IT-CTO', 'E4'],
  ['POS-006', 'POS-002', 'HR Manager', 'Human Resources', 'HR-MGR', 'M3'],
  ['POS-007', 'POS-002', 'Recruitment Specialist', 'Human Resources', 'HR-REC', 'S2'],
  ['POS-008', 'POS-002', 'Training Coordinator', 'Human Resources', 'HR-TRN', 'S2'],
  ['POS-009', 'POS-003', 'Accounting Manager', 'Finance', 'FIN-ACC-MGR', 'M3'],
  ['POS-010', 'POS-003', 'Tax Specialist', 'Finance', 'FIN-TAX', 'S2'],
  ['POS-011', 'POS-003', 'Budget Analyst', 'Finance', 'FIN-BUD', 'S2'],
  ['POS-012', 'POS-004', 'Plant Manager', 'Operations', 'OPS-PLT-MGR', 'M3'],
  ['POS-013', 'POS-004', 'Production Supervisor', 'Operations', 'OPS-PRD-SPV', 'M2'],
  ['POS-014', 'POS-004', 'Quality Assurance Lead', 'Operations', 'OPS-QA', 'M2'],
  ['POS-015', 'POS-005', 'IT Manager', 'Information Technology', 'IT-MGR', 'M3'],
  ['POS-016', 'POS-005', 'Backend Developer', 'Information Technology', 'IT-BE', 'S2'],
  ['POS-017', 'POS-005', 'Frontend Developer', 'Information Technology', 'IT-FE', 'S2'],
  ['POS-018', 'POS-005', 'System Administrator', 'Information Technology', 'IT-SYS', 'S2'],
  ['POS-019', 'POS-001', 'Sales Director', 'Sales', 'SLS-DIR', 'E3'],
  ['POS-020', 'POS-019', 'Regional Sales Manager', 'Sales', 'SLS-RSM', 'M3'],
  ['POS-021', 'POS-019', 'Account Executive', 'Sales', 'SLS-AE', 'S2'],
  ['POS-022', 'POS-001', 'Marketing Director', 'Marketing', 'MKT-DIR', 'E3'],
  ['POS-023', 'POS-022', 'Brand Manager', 'Marketing', 'MKT-BRD', 'M3'],
  ['POS-024', 'POS-022', 'Digital Marketing Specialist', 'Marketing', 'MKT-DGT', 'S2'],
  ['POS-025', 'POS-001', 'Procurement Manager', 'Procurement', 'PRC-MGR', 'M3'],
  ['POS-026', 'POS-025', 'Purchasing Officer', 'Procurement', 'PRC-PUR', 'S2'],
  ['POS-027', 'POS-001', 'Legal Counsel', 'Legal', 'LGL-CNS', 'M3'],
  ['POS-028', 'POS-027', 'Compliance Officer', 'Legal', 'LGL-CMP', 'S2'],
  ['POS-029', 'POS-001', 'Customer Service Manager', 'Customer Service', 'CS-MGR', 'M3'],
  ['POS-030', 'POS-029', 'Customer Support Agent', 'Customer Service', 'CS-AGT', 'S1']
];

const names = [
  'Andi Pratama',
  'Budi Santoso',
  'Citra Lestari',
  'Dewi Anggraini',
  'Eko Wijaya',
  'Fajar Nugroho',
  'Gita Maharani',
  'Hendra Saputra',
  'Indah Permata',
  'Joko Susilo',
  'Kartika Putri',
  'Lukman Hakim',
  'Maya Sari',
  'Nadia Rahma',
  'Oscar Wibowo',
  'Putri Amelia',
  'Qori Maulana',
  'Rina Marlina',
  'Satria Aditya',
  'Tania Kusuma',
  'Umar Farhan',
  'Vina Oktaviani',
  'Wahyu Ramadhan',
  'Xenia Prameswari',
  'Yoga Firmansyah',
  'Zahra Nabila',
  'Arman Hidayat',
  'Bella Safitri',
  'Chandra Gunawan',
  'Dian Puspita'
];

function dateAt(index) {
  const month = String((index % 12) + 1).padStart(2, '0');
  const day = String((index % 25) + 1).padStart(2, '0');
  return `2026-${month}-${day}`;
}

function reviewDateAt(index) {
  const month = String((index % 12) + 1).padStart(2, '0');
  const day = String((index % 25) + 1).padStart(2, '0');
  return `2027-${month}-${day}`;
}

async function upsertEmployeeUser(connection, index, name) {
  const username = `employee${String(index + 1).padStart(2, '0')}`;
  const { hash, salt } = hashPassword('employee12345');

  await connection.execute(
    `INSERT INTO users (username, password_hash, salt, role, display_name, active)
     VALUES (?, ?, ?, 'employee', ?, 1)
     ON DUPLICATE KEY UPDATE
       role = 'employee',
       display_name = VALUES(display_name),
       active = 1`,
    [username, hash, salt, name]
  );
}

async function main() {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [[admin]] = await connection.execute("SELECT id FROM users WHERE username = 'admin' LIMIT 1");
    const adminId = admin ? admin.id : null;

    await connection.execute("DELETE FROM audit_logs WHERE action = 'seed_dummy'");

    for (let index = 0; index < positions.length; index += 1) {
      const [id, parentId, title, department, jobCode, grade] = positions[index];
      const employeeId = `EMP-${String(index + 1).padStart(3, '0')}`;
      const employeeName = names[index];
      const effectiveDate = dateAt(index);
      const reviewDate = reviewDateAt(index);
      const status = index % 10 === 0 ? 'draft' : 'active';
      const headcount = index % 5 === 0 ? 2 : 1;

      await upsertEmployeeUser(connection, index, employeeName);

      await connection.execute(
        `INSERT INTO positions
           (id, parent_id, nama_jabatan, departemen, job_code, grade, status, location, cost_center,
            approved_headcount, effective_date, effective_end_date, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
         ON DUPLICATE KEY UPDATE
           parent_id = VALUES(parent_id),
           nama_jabatan = VALUES(nama_jabatan),
           departemen = VALUES(departemen),
           job_code = VALUES(job_code),
           grade = VALUES(grade),
           status = VALUES(status),
           location = VALUES(location),
           cost_center = VALUES(cost_center),
           approved_headcount = VALUES(approved_headcount),
           effective_date = VALUES(effective_date),
           effective_end_date = VALUES(effective_end_date),
           updated_at = VALUES(updated_at)`,
        [
          id,
          parentId,
          title,
          department,
          jobCode,
          grade,
          status,
          index % 2 === 0 ? 'Jakarta' : 'Bandung',
          `${department.split(' ')[0].toUpperCase()}-${String(index + 1).padStart(3, '0')}`,
          headcount,
          effectiveDate,
          effectiveDate
        ]
      );

      await connection.execute(
        `INSERT INTO job_descriptions
           (position_id, ringkasan, tugas_json, wewenang_json, kualifikasi_json)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           ringkasan = VALUES(ringkasan),
           tugas_json = VALUES(tugas_json),
           wewenang_json = VALUES(wewenang_json),
           kualifikasi_json = VALUES(kualifikasi_json)`,
        [
          id,
          `${title} bertanggung jawab menjalankan fungsi ${department} sesuai target perusahaan.`,
          JSON.stringify([
            `Menyusun rencana kerja untuk fungsi ${department}`,
            `Melakukan koordinasi lintas tim terkait ${title}`,
            'Membuat laporan kinerja berkala',
            'Menjaga kepatuhan terhadap prosedur internal'
          ]),
          JSON.stringify([
            'Mengusulkan perbaikan proses kerja',
            'Mengakses data yang relevan dengan ruang lingkup jabatan',
            'Melakukan eskalasi keputusan sesuai matriks otorisasi'
          ]),
          JSON.stringify({
            pendidikan: grade.startsWith('E') || grade.startsWith('M') ? 'S1/S2' : 'D3/S1',
            pengalaman: grade.startsWith('E') ? '10 tahun' : grade.startsWith('M') ? '5 tahun' : '2 tahun',
            kompetensi: ['komunikasi', 'analisis', 'kepemimpinan', 'problem solving']
          })
        ]
      );

      await connection.execute(
        `INSERT INTO document_controls
           (position_id, document_no, revision, effective_date, review_date, prepared_by,
            reviewed_by, approved_by, approval_status, change_notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           document_no = VALUES(document_no),
           revision = VALUES(revision),
           effective_date = VALUES(effective_date),
           review_date = VALUES(review_date),
           prepared_by = VALUES(prepared_by),
           reviewed_by = VALUES(reviewed_by),
           approved_by = VALUES(approved_by),
           approval_status = VALUES(approval_status),
           change_notes = VALUES(change_notes)`,
        [
          id,
          `JD-${jobCode}`,
          index % 3 === 0 ? 'Rev. 01' : 'Rev. 00',
          effectiveDate,
          reviewDate,
          'HR Documentation',
          'Department Head',
          'Director',
          status === 'draft' ? 'draft' : 'approved',
          'Dummy data untuk pengujian API'
        ]
      );

      const [[existingAssignment]] = await connection.execute(
        'SELECT id FROM employee_assignments WHERE position_id = ? AND employee_id = ? LIMIT 1',
        [id, employeeId]
      );
      let assignmentId = existingAssignment ? existingAssignment.id : null;

      if (assignmentId) {
        await connection.execute(
          `UPDATE employee_assignments
           SET employee_name = ?, assignment_status = 'active', start_date = ?, end_date = NULL
           WHERE id = ?`,
          [employeeName, effectiveDate, assignmentId]
        );
      } else {
        const [assignmentResult] = await connection.execute(
          `INSERT INTO employee_assignments
             (position_id, employee_id, employee_name, assignment_status, start_date, end_date)
           VALUES (?, ?, ?, 'active', ?, NULL)`,
          [id, employeeId, employeeName, effectiveDate]
        );
        assignmentId = assignmentResult.insertId;
      }

      const [[existingMovement]] = await connection.execute(
        `SELECT id
         FROM movement_history
         WHERE position_id = ? AND employee_id = ? AND movement_type = 'assignment'
         LIMIT 1`,
        [id, employeeId]
      );

      if (existingMovement) {
        await connection.execute(
          `UPDATE movement_history
           SET employee_name = ?, from_position_id = NULL, to_position_id = ?, effective_date = ?, notes = ?
           WHERE id = ?`,
          [
            employeeName,
            id,
            effectiveDate,
            `Penempatan awal ${employeeName} sebagai ${title}`,
            existingMovement.id
          ]
        );
      } else {
        await connection.execute(
          `INSERT INTO movement_history
             (position_id, movement_type, employee_id, employee_name, from_position_id, to_position_id,
              effective_date, notes)
           VALUES (?, 'assignment', ?, ?, NULL, ?, ?, ?)`,
          [id, employeeId, employeeName, id, effectiveDate, `Penempatan awal ${employeeName} sebagai ${title}`]
        );
      }

      await connection.execute(
        `INSERT INTO position_versions
           (position_id, version_no, effective_date, effective_end_date, snapshot_json, created_by)
         VALUES (?, 1, ?, NULL, ?, ?)
         ON DUPLICATE KEY UPDATE
           effective_date = VALUES(effective_date),
           effective_end_date = VALUES(effective_end_date),
           snapshot_json = VALUES(snapshot_json),
           created_by = VALUES(created_by)`,
        [
          id,
          effectiveDate,
          JSON.stringify({
            id,
            parent_id: parentId,
            nama_jabatan: title,
            departemen: department,
            job_code: jobCode,
            grade,
            status,
            location: index % 2 === 0 ? 'Jakarta' : 'Bandung',
            approved_headcount: headcount
          }),
          adminId
        ]
      );

      const [[existingWorkflow]] = await connection.execute(
        `SELECT id
         FROM approval_workflows
         WHERE entity_type = 'position' AND entity_id = ? AND action = 'initial_dummy_seed'
         LIMIT 1`,
        [id]
      );

      if (existingWorkflow) {
        await connection.execute(
          `UPDATE approval_workflows
           SET status = ?, submitted_by = ?, reviewed_by = ?, reviewed_at = NOW(), notes = ?
           WHERE id = ?`,
          [
            status === 'draft' ? 'submitted' : 'approved',
            adminId,
            adminId,
            `Approval workflow dummy untuk ${title}`,
            existingWorkflow.id
          ]
        );
      } else {
        await connection.execute(
          `INSERT INTO approval_workflows
             (entity_type, entity_id, action, status, submitted_by, reviewed_by, reviewed_at, notes)
           VALUES ('position', ?, 'initial_dummy_seed', ?, ?, ?, NOW(), ?)`,
          [
            id,
            status === 'draft' ? 'submitted' : 'approved',
            adminId,
            adminId,
            `Approval workflow dummy untuk ${title}`
          ]
        );
      }

      await connection.execute(
        `INSERT INTO audit_logs
           (actor_user_id, action, entity_type, entity_id, before_json, after_json, ip_address)
         VALUES (?, 'seed_dummy', 'position', ?, NULL, ?, '127.0.0.1')`,
        [
          adminId,
          id,
          JSON.stringify({
            position_id: id,
            assignment_id: assignmentId,
            employee_id: employeeId
          })
        ]
      );
    }

    await connection.commit();
    console.log('Dummy data ready: 30 complete position records.');
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
    await pool.end();
  }
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
