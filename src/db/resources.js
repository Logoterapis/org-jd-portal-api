const resources = {
  users: {
    table: 'users',
    entityType: 'user',
    pk: 'id',
    autoIncrement: true,
    adminOnly: true,
    searchColumns: ['username', 'display_name', 'role'],
    selectColumns: ['id', 'username', 'role', 'display_name', 'active', 'created_at', 'updated_at'],
    writableColumns: ['username', 'password', 'role', 'display_name', 'active'],
    requiredOnCreate: ['username', 'password', 'display_name']
  },
  sessions: {
    table: 'sessions',
    entityType: 'session',
    pk: 'token_hash',
    adminOnly: true,
    searchColumns: ['token_hash'],
    selectColumns: ['token_hash', 'user_id', 'expires_at', 'created_at'],
    writableColumns: ['token_hash', 'user_id', 'expires_at'],
    requiredOnCreate: ['token_hash', 'user_id', 'expires_at']
  },
  positions: {
    table: 'positions',
    entityType: 'position',
    pk: 'id',
    searchColumns: ['id', 'nama_jabatan', 'departemen', 'job_code', 'grade', 'location', 'cost_center'],
    selectColumns: [
      'id',
      'parent_id',
      'nama_jabatan',
      'departemen',
      'job_code',
      'grade',
      'status',
      'location',
      'cost_center',
      'approved_headcount',
      'effective_date',
      'effective_end_date',
      'updated_at',
      'created_at',
      'row_updated_at'
    ],
    writableColumns: [
      'id',
      'parent_id',
      'nama_jabatan',
      'departemen',
      'job_code',
      'grade',
      'status',
      'location',
      'cost_center',
      'approved_headcount',
      'effective_date',
      'effective_end_date',
      'updated_at'
    ],
    requiredOnCreate: ['id', 'nama_jabatan', 'effective_date', 'updated_at']
  },
  job_descriptions: {
    table: 'job_descriptions',
    entityType: 'job_description',
    pk: 'position_id',
    searchColumns: ['position_id', 'ringkasan'],
    selectColumns: ['position_id', 'ringkasan', 'tugas_json', 'wewenang_json', 'kualifikasi_json', 'created_at', 'updated_at'],
    writableColumns: ['position_id', 'ringkasan', 'tugas_json', 'wewenang_json', 'kualifikasi_json'],
    jsonColumns: ['tugas_json', 'wewenang_json', 'kualifikasi_json'],
    requiredOnCreate: ['position_id', 'ringkasan', 'tugas_json', 'wewenang_json', 'kualifikasi_json']
  },
  document_controls: {
    table: 'document_controls',
    entityType: 'document_control',
    pk: 'position_id',
    searchColumns: ['position_id', 'document_no', 'revision', 'prepared_by', 'reviewed_by', 'approved_by'],
    selectColumns: [
      'position_id',
      'document_no',
      'revision',
      'effective_date',
      'review_date',
      'prepared_by',
      'reviewed_by',
      'approved_by',
      'approval_status',
      'change_notes',
      'created_at',
      'updated_at'
    ],
    writableColumns: [
      'position_id',
      'document_no',
      'revision',
      'effective_date',
      'review_date',
      'prepared_by',
      'reviewed_by',
      'approved_by',
      'approval_status',
      'change_notes'
    ],
    requiredOnCreate: ['position_id', 'document_no', 'effective_date']
  },
  employee_assignments: {
    table: 'employee_assignments',
    entityType: 'employee_assignment',
    pk: 'id',
    autoIncrement: true,
    searchColumns: ['position_id', 'employee_id', 'employee_name', 'assignment_status'],
    selectColumns: [
      'id',
      'position_id',
      'employee_id',
      'employee_name',
      'assignment_status',
      'start_date',
      'end_date',
      'created_at',
      'updated_at'
    ],
    writableColumns: ['position_id', 'employee_id', 'employee_name', 'assignment_status', 'start_date', 'end_date'],
    requiredOnCreate: ['position_id']
  },
  movement_history: {
    table: 'movement_history',
    entityType: 'movement_history',
    pk: 'id',
    autoIncrement: true,
    searchColumns: ['position_id', 'employee_id', 'employee_name', 'movement_type', 'notes'],
    selectColumns: [
      'id',
      'position_id',
      'movement_type',
      'employee_id',
      'employee_name',
      'from_position_id',
      'to_position_id',
      'effective_date',
      'notes',
      'created_at',
      'updated_at'
    ],
    writableColumns: [
      'position_id',
      'movement_type',
      'employee_id',
      'employee_name',
      'from_position_id',
      'to_position_id',
      'effective_date',
      'notes'
    ],
    requiredOnCreate: ['position_id']
  },
  position_versions: {
    table: 'position_versions',
    entityType: 'position_version',
    pk: 'id',
    autoIncrement: true,
    searchColumns: ['position_id'],
    selectColumns: [
      'id',
      'position_id',
      'version_no',
      'effective_date',
      'effective_end_date',
      'snapshot_json',
      'created_by',
      'created_at'
    ],
    writableColumns: ['position_id', 'version_no', 'effective_date', 'effective_end_date', 'snapshot_json', 'created_by'],
    jsonColumns: ['snapshot_json'],
    requiredOnCreate: ['position_id', 'version_no', 'effective_date', 'snapshot_json']
  },
  approval_workflows: {
    table: 'approval_workflows',
    entityType: 'approval_workflow',
    pk: 'id',
    autoIncrement: true,
    searchColumns: ['entity_type', 'entity_id', 'action', 'status', 'notes'],
    selectColumns: [
      'id',
      'entity_type',
      'entity_id',
      'action',
      'status',
      'submitted_by',
      'reviewed_by',
      'reviewed_at',
      'notes',
      'created_at',
      'updated_at'
    ],
    writableColumns: ['entity_type', 'entity_id', 'action', 'status', 'submitted_by', 'reviewed_by', 'reviewed_at', 'notes'],
    requiredOnCreate: ['entity_id']
  },
  audit_logs: {
    table: 'audit_logs',
    entityType: 'audit_log',
    pk: 'id',
    autoIncrement: true,
    adminOnly: true,
    searchColumns: ['action', 'entity_type', 'entity_id', 'ip_address'],
    selectColumns: ['id', 'actor_user_id', 'action', 'entity_type', 'entity_id', 'before_json', 'after_json', 'ip_address', 'created_at'],
    writableColumns: ['actor_user_id', 'action', 'entity_type', 'entity_id', 'before_json', 'after_json', 'ip_address'],
    jsonColumns: ['before_json', 'after_json'],
    requiredOnCreate: ['action', 'entity_type']
  }
};

module.exports = { resources };
