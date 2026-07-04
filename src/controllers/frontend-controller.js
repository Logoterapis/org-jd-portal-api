const { pool } = require('../db/pool');
const { asyncHandler } = require('../utils/async-handler');
const { badRequest, notFound } = require('../utils/http-error');

const POSITION_STATUSES = ['active', 'draft', 'inactive', 'obsolete'];
const APPROVAL_STATUSES = ['draft', 'reviewed', 'approved', 'obsolete'];

function nextRevision(revision) {
  const text = String(revision || '').trim();
  const match = text.match(/^(.*?)(\d+)\s*$/);
  if (!match) return 'Rev. 01';
  return `${match[1]}${String(Number(match[2]) + 1).padStart(match[2].length, '0')}`;
}

function parseJson(value, fallback) {
  if (value == null || value === '') return fallback;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch (_err) {
    return fallback;
  }
}

function toList(value) {
  const parsed = parseJson(value, value);
  if (Array.isArray(parsed)) return parsed.map((item) => String(item));
  if (parsed && typeof parsed === 'object') {
    return Object.entries(parsed).map(([key, item]) => `${key}: ${Array.isArray(item) ? item.join(', ') : item}`);
  }
  if (typeof parsed === 'string' && parsed.trim()) return [parsed.trim()];
  return [];
}

function normalizePosition(item) {
  const id = String(item.id || '').trim();
  const effectiveDate = item.effective_date || new Date().toISOString().slice(0, 10);

  return {
    id,
    nama_jabatan: String(item.nama_jabatan || 'Untitled Position').trim() || 'Untitled Position',
    parent_id: item.parent_id ? String(item.parent_id).trim() : null,
    departemen: String(item.departemen || '-').trim() || '-',
    job_code: String(item.job_code || '-').trim() || '-',
    grade: String(item.grade || '-').trim() || '-',
    status: POSITION_STATUSES.includes(item.status) ? item.status : 'active',
    location: String(item.location || '-').trim() || '-',
    cost_center: String(item.cost_center || '-').trim() || '-',
    approved_headcount:
      Number.isFinite(Number(item.approved_headcount)) && Number(item.approved_headcount) > 0
        ? Number(item.approved_headcount)
        : 1,
    effective_date: effectiveDate,
    effective_end_date: item.effective_end_date || null,
    updated_at: item.updated_at || effectiveDate,
    incumbents: Array.isArray(item.incumbents) ? item.incumbents : [],
    movement_history: Array.isArray(item.movement_history) ? item.movement_history : [],
    document_control: {
      document_no: item.document_control?.document_no || `JD-${id.toUpperCase()}`,
      revision: item.document_control?.revision || 'Rev. 00',
      effective_date: item.document_control?.effective_date || effectiveDate,
      review_date: item.document_control?.review_date || null,
      prepared_by: item.document_control?.prepared_by || '',
      reviewed_by: item.document_control?.reviewed_by || '',
      approved_by: item.document_control?.approved_by || '',
      approval_status: APPROVAL_STATUSES.includes(item.document_control?.approval_status)
        ? item.document_control.approval_status
        : 'draft',
      change_notes: item.document_control?.change_notes || ''
    },
    deskripsi_pekerjaan: {
      ringkasan: item.deskripsi_pekerjaan?.ringkasan || '',
      tugas: Array.isArray(item.deskripsi_pekerjaan?.tugas) ? item.deskripsi_pekerjaan.tugas : [],
      wewenang: Array.isArray(item.deskripsi_pekerjaan?.wewenang) ? item.deskripsi_pekerjaan.wewenang : [],
      kualifikasi: Array.isArray(item.deskripsi_pekerjaan?.kualifikasi) ? item.deskripsi_pekerjaan.kualifikasi : []
    }
  };
}

function validateStructure(items) {
  const errors = [];
  const ids = items.map((item) => item.id);
  const idSet = new Set(ids);

  if (items.some((item) => !item.id)) errors.push('Ada posisi tanpa ID.');
  if (idSet.size !== ids.length) errors.push('Ada ID posisi yang duplikat.');

  for (const item of items) {
    if (item.parent_id && !idSet.has(item.parent_id)) errors.push(`Parent position tidak ditemukan untuk ${item.nama_jabatan}.`);
    if (item.parent_id === item.id) errors.push(`${item.nama_jabatan} tidak boleh menjadi atasan dirinya sendiri.`);
  }

  for (const item of items) {
    const seen = new Set([item.id]);
    let parentId = item.parent_id;
    while (parentId) {
      if (seen.has(parentId)) {
        errors.push(`Circular reporting terdeteksi pada ${item.nama_jabatan}.`);
        break;
      }
      seen.add(parentId);
      parentId = items.find((candidate) => candidate.id === parentId)?.parent_id || null;
    }
  }

  return errors;
}

async function getOrgDataFromDb(db = pool, asOfDate) {
  if (asOfDate) return getOrgDataAsOf(db, asOfDate);

  const [rows] = await db.execute(
    `SELECT p.*,
            jd.ringkasan, jd.tugas_json, jd.wewenang_json, jd.kualifikasi_json,
            dc.document_no, dc.revision, dc.effective_date AS dc_effective_date, dc.review_date,
            dc.prepared_by, dc.reviewed_by, dc.approved_by, dc.approval_status, dc.change_notes
     FROM positions p
     LEFT JOIN job_descriptions jd ON jd.position_id = p.id
     LEFT JOIN document_controls dc ON dc.position_id = p.id
     ORDER BY p.id`
  );

  const [assignments] = await db.execute(
    'SELECT position_id, employee_id, employee_name, assignment_status, start_date, end_date FROM employee_assignments ORDER BY id'
  );
  const [movements] = await db.execute(
    `SELECT position_id, movement_type, employee_id, employee_name, from_position_id, to_position_id, effective_date, notes
     FROM movement_history
     ORDER BY id`
  );

  const assignmentsByPosition = Map.groupBy(assignments, (row) => row.position_id);
  const movementsByPosition = Map.groupBy(movements, (row) => row.position_id);

  return rows.map((row) => ({
    id: row.id,
    nama_jabatan: row.nama_jabatan,
    parent_id: row.parent_id,
    departemen: row.departemen,
    job_code: row.job_code,
    grade: row.grade,
    status: row.status,
    location: row.location,
    cost_center: row.cost_center,
    approved_headcount: Number(row.approved_headcount || 1),
    effective_date: row.effective_date,
    effective_end_date: row.effective_end_date,
    updated_at: row.updated_at,
    incumbents: (assignmentsByPosition.get(row.id) || []).map(({ position_id, ...assignment }) => assignment),
    movement_history: (movementsByPosition.get(row.id) || []).map(({ position_id, ...movement }) => movement),
    document_control: {
      document_no: row.document_no || `JD-${String(row.id).toUpperCase()}`,
      revision: row.revision || 'Rev. 00',
      effective_date: row.dc_effective_date || row.effective_date,
      review_date: row.review_date || '',
      prepared_by: row.prepared_by || '',
      reviewed_by: row.reviewed_by || '',
      approved_by: row.approved_by || '',
      approval_status: row.approval_status || 'draft',
      change_notes: row.change_notes || ''
    },
    deskripsi_pekerjaan: {
      ringkasan: row.ringkasan || '',
      tugas: toList(row.tugas_json),
      wewenang: toList(row.wewenang_json),
      kualifikasi: toList(row.kualifikasi_json)
    }
  }));
}

async function getOrgDataAsOf(db, asOfDate) {
  const asOf = String(asOfDate || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) return getOrgDataFromDb(db);

  const [rows] = await db.execute(
    `SELECT pv.snapshot_json
     FROM position_versions pv
     INNER JOIN (
       SELECT position_id, MAX(version_no) AS version_no
       FROM position_versions
       WHERE effective_date <= ?
         AND (effective_end_date IS NULL OR effective_end_date >= ?)
       GROUP BY position_id
     ) latest ON latest.position_id = pv.position_id AND latest.version_no = pv.version_no
     ORDER BY pv.position_id`,
    [asOf, asOf]
  );

  return rows.map((row) => normalizePosition(parseJson(row.snapshot_json, {}))).filter((item) => item.id);
}

async function createVersion(db, position, actorUserId) {
  const [[latest]] = await db.execute('SELECT COALESCE(MAX(version_no), 0) AS version_no FROM position_versions WHERE position_id = ?', [
    position.id
  ]);

  await db.execute(
    `INSERT INTO position_versions (position_id, version_no, effective_date, effective_end_date, snapshot_json, created_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      position.id,
      Number(latest.version_no || 0) + 1,
      position.effective_date,
      position.effective_end_date || null,
      JSON.stringify(position),
      actorUserId || null
    ]
  );
}

async function writeAudit(db, req, action, entityType, entityId, before, after) {
  await db.execute(
    `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, before_json, after_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      req.user?.id || null,
      action,
      entityType,
      entityId || null,
      before ? JSON.stringify(before) : null,
      after ? JSON.stringify(after) : null,
      req.ip
    ]
  );
}

async function upsertPositionBundle(db, item, actorUserId) {
  const position = normalizePosition(item);

  await db.execute(
    `INSERT INTO positions
       (id, parent_id, nama_jabatan, departemen, job_code, grade, status, location, cost_center,
        approved_headcount, effective_date, effective_end_date, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      position.id,
      position.parent_id,
      position.nama_jabatan,
      position.departemen,
      position.job_code,
      position.grade,
      position.status,
      position.location,
      position.cost_center,
      position.approved_headcount,
      position.effective_date,
      position.effective_end_date,
      position.updated_at
    ]
  );

  await db.execute('DELETE FROM movement_history WHERE position_id = ?', [position.id]);
  await db.execute('DELETE FROM employee_assignments WHERE position_id = ?', [position.id]);
  await db.execute('DELETE FROM document_controls WHERE position_id = ?', [position.id]);
  await db.execute('DELETE FROM job_descriptions WHERE position_id = ?', [position.id]);

  await db.execute(
    `INSERT INTO job_descriptions (position_id, ringkasan, tugas_json, wewenang_json, kualifikasi_json)
     VALUES (?, ?, ?, ?, ?)`,
    [
      position.id,
      position.deskripsi_pekerjaan.ringkasan,
      JSON.stringify(position.deskripsi_pekerjaan.tugas),
      JSON.stringify(position.deskripsi_pekerjaan.wewenang),
      JSON.stringify(position.deskripsi_pekerjaan.kualifikasi)
    ]
  );

  await db.execute(
    `INSERT INTO document_controls
       (position_id, document_no, revision, effective_date, review_date, prepared_by, reviewed_by,
        approved_by, approval_status, change_notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      position.id,
      position.document_control.document_no,
      position.document_control.revision,
      position.document_control.effective_date,
      position.document_control.review_date || null,
      position.document_control.prepared_by,
      position.document_control.reviewed_by,
      position.document_control.approved_by,
      position.document_control.approval_status,
      position.document_control.change_notes
    ]
  );

  for (const incumbent of position.incumbents) {
    await db.execute(
      `INSERT INTO employee_assignments
         (position_id, employee_id, employee_name, assignment_status, start_date, end_date)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        position.id,
        incumbent.employee_id || null,
        incumbent.employee_name || null,
        incumbent.assignment_status || 'active',
        incumbent.start_date || null,
        incumbent.end_date || null
      ]
    );
  }

  for (const movement of position.movement_history) {
    await db.execute(
      `INSERT INTO movement_history
         (position_id, movement_type, employee_id, employee_name, from_position_id, to_position_id, effective_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        position.id,
        movement.movement_type || null,
        movement.employee_id || null,
        movement.employee_name || null,
        movement.from_position_id || null,
        movement.to_position_id || position.id,
        movement.effective_date || null,
        movement.notes || null
      ]
    );
  }

  await createVersion(db, position, actorUserId);
  return position;
}

async function replaceAllOrgData(db, req, items, action) {
  const normalized = items.map(normalizePosition).filter((item) => item.id);
  const errors = validateStructure(normalized);
  if (errors.length) throw badRequest(errors[0], { errors });

  await db.execute('DELETE FROM audit_logs WHERE entity_type = "org_data" AND action IN ("save_org_data", "import_org_data")');
  await db.execute('DELETE FROM approval_workflows');
  await db.execute('DELETE FROM position_versions');
  await db.execute('DELETE FROM movement_history');
  await db.execute('DELETE FROM employee_assignments');
  await db.execute('DELETE FROM document_controls');
  await db.execute('DELETE FROM job_descriptions');
  await db.execute('UPDATE positions SET parent_id = NULL');
  await db.execute('DELETE FROM positions');

  for (const item of normalized) {
    await upsertPositionBundle(db, { ...item, parent_id: null }, req.user.id);
  }

  for (const item of normalized) {
    await db.execute('UPDATE positions SET parent_id = ? WHERE id = ?', [item.parent_id || null, item.id]);
  }

  for (const item of normalized) {
    await db.execute(
      `INSERT INTO approval_workflows (entity_type, entity_id, action, status, submitted_by, reviewed_by, reviewed_at, notes)
       VALUES ('position', ?, 'position_change', ?, ?, ?, NOW(), ?)`,
      [
        item.id,
        item.document_control.approval_status === 'approved' ? 'approved' : 'submitted',
        req.user.id,
        item.document_control.approval_status === 'approved' ? req.user.id : null,
        `${action}: ${item.nama_jabatan}`
      ]
    );
  }

  await writeAudit(db, req, action, 'org_data', null, null, normalized);
}

const me = asyncHandler(async (req, res) => {
  res.json(req.user);
});

const getOrgData = asyncHandler(async (req, res) => {
  res.json(await getOrgDataFromDb(pool, req.query.as_of));
});

const saveOrgData = asyncHandler(async (req, res) => {
  const positions = Array.isArray(req.body) ? req.body : req.body.positions;
  if (!Array.isArray(positions)) throw badRequest('positions must be an array');

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await replaceAllOrgData(connection, req, positions, req.path.includes('import') ? 'import_org_data' : 'save_org_data');
    await connection.commit();
    res.json({ ok: true, positions: await getOrgDataFromDb(pool) });
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
});

const createPosition = asyncHandler(async (req, res) => {
  const position = normalizePosition(req.body.position || req.body);
  if (!position.id) throw badRequest('position payload is required');

  const existing = await getOrgDataFromDb(pool);
  const errors = validateStructure([...existing, position]);
  if (errors.length) throw badRequest(errors[0], { errors });

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await upsertPositionBundle(connection, position, req.user.id);
    await writeAudit(connection, req, 'create_position', 'position', position.id, null, position);
    await connection.commit();
    res.status(201).json({ ok: true, position, positions: await getOrgDataFromDb(pool) });
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
});

const updatePosition = asyncHandler(async (req, res) => {
  const positionId = req.params.id;
  const before = (await getOrgDataFromDb(pool)).find((item) => item.id === positionId);
  if (!before) throw notFound('Position not found');

  const position = normalizePosition({ ...(req.body.position || req.body), id: positionId });
  const candidate = (await getOrgDataFromDb(pool)).map((item) => (item.id === positionId ? position : item));
  const errors = validateStructure(candidate);
  if (errors.length) throw badRequest(errors[0], { errors });

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await upsertPositionBundle(connection, position, req.user.id);
    await writeAudit(connection, req, 'update_position', 'position', position.id, before, position);
    await connection.commit();
    res.json({ ok: true, position, positions: await getOrgDataFromDb(pool) });
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
});

const createDraftRevision = asyncHandler(async (req, res) => {
  const positionId = req.params.id;
  const item = (await getOrgDataFromDb(pool)).find((position) => position.id === positionId);
  if (!item) throw notFound('Position not found');

  const before = JSON.parse(JSON.stringify(item));
  item.updated_at = new Date().toISOString().slice(0, 10);
  item.document_control.revision = nextRevision(item.document_control.revision);
  item.document_control.approval_status = 'draft';
  item.document_control.reviewed_by = '';
  item.document_control.approved_by = '';
  item.document_control.change_notes = req.body.notes || `Draft revision created from ${before.document_control.revision}.`;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await upsertPositionBundle(connection, item, req.user.id);
    await writeAudit(connection, req, 'create_draft_revision', 'position', positionId, before, item);
    await connection.commit();
    res.json({ ok: true, position: item, positions: await getOrgDataFromDb(pool) });
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
});

const updatePositionStatus = asyncHandler(async (req, res) => {
  const positionId = req.params.id;
  const item = (await getOrgDataFromDb(pool)).find((position) => position.id === positionId);
  if (!item) throw notFound('Position not found');
  if (!POSITION_STATUSES.includes(req.body.status)) throw badRequest('Invalid position status');

  item.status = req.body.status;
  item.updated_at = new Date().toISOString().slice(0, 10);
  req.body.position = item;
  return updatePosition(req, res);
});

const updateReportingLine = asyncHandler(async (req, res) => {
  const positionId = req.params.id;
  const item = (await getOrgDataFromDb(pool)).find((position) => position.id === positionId);
  if (!item) throw notFound('Position not found');
  item.parent_id = req.body.parent_id || null;
  item.updated_at = new Date().toISOString().slice(0, 10);
  req.body.position = item;
  return updatePosition(req, res);
});

const getApprovals = asyncHandler(async (_req, res) => {
  const [rows] = await pool.execute(
    `SELECT aw.*, submitter.username AS submitted_by_username, reviewer.username AS reviewed_by_username
     FROM approval_workflows aw
     LEFT JOIN users submitter ON submitter.id = aw.submitted_by
     LEFT JOIN users reviewer ON reviewer.id = aw.reviewed_by
     ORDER BY aw.id DESC
     LIMIT 200`
  );
  res.json(rows);
});

const getAuditLogs = asyncHandler(async (_req, res) => {
  const [rows] = await pool.execute(
    `SELECT a.id, a.action, a.entity_type, a.entity_id, a.before_json, a.after_json, a.ip_address, a.created_at,
            u.username AS actor_username, u.role AS actor_role
     FROM audit_logs a
     LEFT JOIN users u ON u.id = a.actor_user_id
     ORDER BY a.id DESC
     LIMIT 200`
  );
  res.json(rows);
});

const getVersions = asyncHandler(async (req, res) => {
  const [rows] = await pool.execute(
    `SELECT pv.*, u.username AS created_by_username
     FROM position_versions pv
     LEFT JOIN users u ON u.id = pv.created_by
     WHERE pv.position_id = ?
     ORDER BY pv.version_no DESC`,
    [req.params.id]
  );
  res.json(rows.map((row) => ({ ...row, snapshot: normalizePosition(parseJson(row.snapshot_json, {})) })));
});

function valueAtPath(source, pathName) {
  return pathName.split('.').reduce((value, key) => (value == null ? undefined : value[key]), source);
}

function diffSnapshots(fromSnapshot, toSnapshot) {
  const fields = [
    ['nama_jabatan', 'Position Name'],
    ['parent_id', 'Parent Position'],
    ['departemen', 'Department'],
    ['job_code', 'Job Code'],
    ['grade', 'Grade'],
    ['status', 'Position Status'],
    ['location', 'Location'],
    ['cost_center', 'Cost Center'],
    ['approved_headcount', 'Approved Headcount'],
    ['effective_date', 'Effective Date'],
    ['effective_end_date', 'Effective End Date'],
    ['deskripsi_pekerjaan.ringkasan', 'JD Summary'],
    ['deskripsi_pekerjaan.tugas', 'Duties'],
    ['deskripsi_pekerjaan.wewenang', 'Authority'],
    ['deskripsi_pekerjaan.kualifikasi', 'Qualifications'],
    ['document_control.document_no', 'Document No.'],
    ['document_control.revision', 'Revision'],
    ['document_control.approval_status', 'Approval Status'],
    ['document_control.change_notes', 'Change Notes'],
    ['incumbents', 'Incumbents'],
    ['movement_history', 'Movement History']
  ];

  return fields.reduce((changes, [pathName, label]) => {
    const before = valueAtPath(fromSnapshot, pathName);
    const after = valueAtPath(toSnapshot, pathName);
    if (JSON.stringify(before ?? null) !== JSON.stringify(after ?? null)) {
      changes.push({ path: pathName, label, from: before ?? null, to: after ?? null });
    }
    return changes;
  }, []);
}

async function getVersionSnapshot(positionId, versionNo) {
  const [[row]] = await pool.execute(
    `SELECT pv.*, u.username AS created_by_username
     FROM position_versions pv
     LEFT JOIN users u ON u.id = pv.created_by
     WHERE pv.position_id = ? AND pv.version_no = ?
     LIMIT 1`,
    [positionId, versionNo]
  );

  if (!row) return null;
  return { ...row, snapshot: normalizePosition(parseJson(row.snapshot_json, {})) };
}

const compareVersions = asyncHandler(async (req, res) => {
  const fromVersion = Number(req.query.from);
  const toVersion = Number(req.query.to);
  if (!Number.isInteger(fromVersion) || !Number.isInteger(toVersion)) throw badRequest('from and to version numbers are required');

  const from = await getVersionSnapshot(req.params.id, fromVersion);
  const to = await getVersionSnapshot(req.params.id, toVersion);
  if (!from || !to) throw notFound('Version snapshot not found');

  res.json({
    ok: true,
    position_id: req.params.id,
    from: { version_no: from.version_no, created_at: from.created_at, snapshot: from.snapshot },
    to: { version_no: to.version_no, created_at: to.created_at, snapshot: to.snapshot },
    changes: diffSnapshots(from.snapshot, to.snapshot)
  });
});

const restoreVersionAsDraft = asyncHandler(async (req, res) => {
  const positionId = req.params.id;
  const version = await getVersionSnapshot(positionId, Number(req.params.versionNo));
  if (!version) throw notFound('Version snapshot not found');

  const current = (await getOrgDataFromDb(pool)).find((position) => position.id === positionId);
  if (!current) throw notFound('Position not found');

  const restored = normalizePosition({
    ...version.snapshot,
    id: positionId,
    updated_at: new Date().toISOString().slice(0, 10),
    document_control: {
      ...version.snapshot.document_control,
      revision: nextRevision(current.document_control.revision),
      approval_status: 'draft',
      reviewed_by: '',
      approved_by: '',
      change_notes: req.body.notes || `Restored version ${req.params.versionNo} as draft.`
    }
  });

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await upsertPositionBundle(connection, restored, req.user.id);
    await writeAudit(connection, req, 'restore_version_as_draft', 'position', positionId, current, restored);
    await connection.commit();
    res.json({ ok: true, position: restored, positions: await getOrgDataFromDb(pool), versions: [] });
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
});

const submitForApproval = asyncHandler(async (req, res) => {
  const positionId = req.params.id;
  const item = (await getOrgDataFromDb(pool)).find((position) => position.id === positionId);
  if (!item) throw notFound('Position not found');

  item.document_control.approval_status = 'reviewed';
  item.document_control.reviewed_by = item.document_control.reviewed_by || req.user.display_name;
  item.document_control.change_notes = req.body.notes || item.document_control.change_notes || 'Submitted for approval.';

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await upsertPositionBundle(connection, item, req.user.id);
    await connection.execute(
      `INSERT INTO approval_workflows (entity_type, entity_id, action, status, submitted_by, notes)
       VALUES ('position', ?, 'position_change', 'submitted', ?, ?)`,
      [positionId, req.user.id, req.body.notes || `submit_for_approval: ${item.nama_jabatan}`]
    );
    await writeAudit(connection, req, 'submit_position_approval', 'position', positionId, null, item);
    await connection.commit();
    res.json({ ok: true, position: item, positions: await getOrgDataFromDb(pool) });
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
});

const reviewApproval = asyncHandler(async (req, res) => {
  const status = String(req.body.status || '').trim();
  if (!['approved', 'rejected', 'obsolete'].includes(status)) throw badRequest('Invalid approval review status');

  const approvalId = Number(req.body.id);
  const [[approval]] = await pool.execute('SELECT * FROM approval_workflows WHERE id = ? LIMIT 1', [approvalId]);
  if (!approval) throw notFound('Approval workflow not found');

  const item = (await getOrgDataFromDb(pool)).find((position) => position.id === approval.entity_id);
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    await connection.execute(
      'UPDATE approval_workflows SET status = ?, reviewed_by = ?, reviewed_at = NOW(), notes = ? WHERE id = ?',
      [status, req.user.id, req.body.notes || approval.notes || '', approvalId]
    );

    if (item) {
      const before = JSON.parse(JSON.stringify(item));
      item.document_control.approval_status = status === 'approved' ? 'approved' : status === 'obsolete' ? 'obsolete' : 'draft';
      item.document_control.reviewed_by = req.user.display_name;
      item.document_control.approved_by = status === 'approved' ? req.user.display_name : '';
      item.document_control.change_notes = req.body.notes || item.document_control.change_notes || '';
      await upsertPositionBundle(connection, item, req.user.id);
      await writeAudit(connection, req, `approval_${status}`, 'position', item.id, before, item);
    }

    await writeAudit(connection, req, 'review_approval', 'approval_workflow', String(approvalId), approval, {
      ...approval,
      status,
      reviewed_by: req.user.id
    });
    await connection.commit();
    res.json({ ok: true, approval: { ...approval, status }, position: item || null, positions: await getOrgDataFromDb(pool) });
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
});

const resetOrgData = asyncHandler(async (_req, res) => {
  res.json({ ok: true, positions: await getOrgDataFromDb(pool) });
});

module.exports = {
  me,
  getOrgData,
  saveOrgData,
  createPosition,
  updatePosition,
  createDraftRevision,
  updatePositionStatus,
  updateReportingLine,
  getApprovals,
  getAuditLogs,
  getVersions,
  compareVersions,
  restoreVersionAsDraft,
  submitForApproval,
  reviewApproval,
  resetOrgData
};
