-- Org Structure & Job Description Portal
-- MariaDB 10.4 / MySQL-compatible schema
-- Target server example:
--   Host: 127.0.0.1
--   Type: MariaDB
--   Version: 10.4.32
--   Charset: utf8mb4

CREATE DATABASE IF NOT EXISTS org_jd_portal
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE org_jd_portal;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS approval_workflows;
DROP TABLE IF EXISTS position_versions;
DROP TABLE IF EXISTS movement_history;
DROP TABLE IF EXISTS employee_assignments;
DROP TABLE IF EXISTS document_controls;
DROP TABLE IF EXISTS job_descriptions;
DROP TABLE IF EXISTS positions;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(80) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  salt VARCHAR(128) NOT NULL,
  role ENUM('employee', 'admin') NOT NULL DEFAULT 'employee',
  display_name VARCHAR(160) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username),
  KEY idx_users_role_active (role, active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sessions (
  token_hash CHAR(64) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (token_hash),
  KEY idx_sessions_user_id (user_id),
  KEY idx_sessions_expires_at (expires_at),
  CONSTRAINT fk_sessions_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE positions (
  id VARCHAR(80) NOT NULL,
  parent_id VARCHAR(80) NULL,
  nama_jabatan VARCHAR(180) NOT NULL,
  departemen VARCHAR(160) NOT NULL DEFAULT '-',
  job_code VARCHAR(80) NOT NULL DEFAULT '-',
  grade VARCHAR(80) NOT NULL DEFAULT '-',
  status ENUM('active', 'draft', 'inactive', 'obsolete') NOT NULL DEFAULT 'active',
  location VARCHAR(160) NOT NULL DEFAULT '-',
  cost_center VARCHAR(120) NOT NULL DEFAULT '-',
  approved_headcount INT UNSIGNED NOT NULL DEFAULT 1,
  effective_date DATE NOT NULL,
  effective_end_date DATE NULL,
  updated_at DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  row_updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_positions_parent_id (parent_id),
  KEY idx_positions_department_status (departemen, status),
  KEY idx_positions_effective_dates (effective_date, effective_end_date),
  CONSTRAINT fk_positions_parent
    FOREIGN KEY (parent_id) REFERENCES positions(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_positions_headcount CHECK (approved_headcount > 0),
  CONSTRAINT chk_positions_effective_range CHECK (effective_end_date IS NULL OR effective_end_date >= effective_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE job_descriptions (
  position_id VARCHAR(80) NOT NULL,
  ringkasan TEXT NOT NULL,
  tugas_json JSON NOT NULL,
  wewenang_json JSON NOT NULL,
  kualifikasi_json JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (position_id),
  CONSTRAINT fk_job_descriptions_position
    FOREIGN KEY (position_id) REFERENCES positions(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE document_controls (
  position_id VARCHAR(80) NOT NULL,
  document_no VARCHAR(120) NOT NULL,
  revision VARCHAR(40) NOT NULL DEFAULT 'Rev. 00',
  effective_date DATE NOT NULL,
  review_date DATE NULL,
  prepared_by VARCHAR(160) NULL,
  reviewed_by VARCHAR(160) NULL,
  approved_by VARCHAR(160) NULL,
  approval_status ENUM('draft', 'reviewed', 'approved', 'obsolete') NOT NULL DEFAULT 'draft',
  change_notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (position_id),
  UNIQUE KEY uq_document_controls_document_no_revision (document_no, revision),
  KEY idx_document_controls_status (approval_status),
  KEY idx_document_controls_dates (effective_date, review_date),
  CONSTRAINT fk_document_controls_position
    FOREIGN KEY (position_id) REFERENCES positions(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE employee_assignments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  position_id VARCHAR(80) NOT NULL,
  employee_id VARCHAR(80) NULL,
  employee_name VARCHAR(180) NULL,
  assignment_status VARCHAR(60) NOT NULL DEFAULT 'active',
  start_date DATE NULL,
  end_date DATE NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_employee_assignments_position (position_id),
  KEY idx_employee_assignments_employee (employee_id),
  KEY idx_employee_assignments_status (assignment_status),
  CONSTRAINT fk_employee_assignments_position
    FOREIGN KEY (position_id) REFERENCES positions(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT chk_employee_assignment_dates CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE movement_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  position_id VARCHAR(80) NOT NULL,
  movement_type ENUM('promotion', 'mutation', 'rotation', 'demotion', 'assignment', 'acting') NULL,
  employee_id VARCHAR(80) NULL,
  employee_name VARCHAR(180) NULL,
  from_position_id VARCHAR(80) NULL,
  to_position_id VARCHAR(80) NULL,
  effective_date DATE NULL,
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_movement_history_position (position_id),
  KEY idx_movement_history_employee (employee_id),
  KEY idx_movement_history_effective_date (effective_date),
  KEY idx_movement_history_from_position (from_position_id),
  KEY idx_movement_history_to_position (to_position_id),
  CONSTRAINT fk_movement_history_position
    FOREIGN KEY (position_id) REFERENCES positions(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_movement_history_from_position
    FOREIGN KEY (from_position_id) REFERENCES positions(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_movement_history_to_position
    FOREIGN KEY (to_position_id) REFERENCES positions(id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE position_versions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  position_id VARCHAR(80) NOT NULL,
  version_no INT UNSIGNED NOT NULL,
  effective_date DATE NOT NULL,
  effective_end_date DATE NULL,
  snapshot_json JSON NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_position_versions_position_version (position_id, version_no),
  KEY idx_position_versions_position (position_id),
  KEY idx_position_versions_effective_dates (effective_date, effective_end_date),
  KEY idx_position_versions_created_by (created_by),
  CONSTRAINT fk_position_versions_position
    FOREIGN KEY (position_id) REFERENCES positions(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_position_versions_created_by
    FOREIGN KEY (created_by) REFERENCES users(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_position_versions_effective_range CHECK (effective_end_date IS NULL OR effective_end_date >= effective_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE approval_workflows (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  entity_type VARCHAR(60) NOT NULL DEFAULT 'position',
  entity_id VARCHAR(80) NOT NULL,
  action VARCHAR(80) NOT NULL DEFAULT 'position_change',
  status ENUM('draft', 'submitted', 'approved', 'rejected', 'obsolete') NOT NULL DEFAULT 'draft',
  submitted_by BIGINT UNSIGNED NULL,
  reviewed_by BIGINT UNSIGNED NULL,
  reviewed_at DATETIME NULL,
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_approval_workflows_entity (entity_type, entity_id),
  KEY idx_approval_workflows_status (status),
  KEY idx_approval_workflows_submitted_by (submitted_by),
  KEY idx_approval_workflows_reviewed_by (reviewed_by),
  CONSTRAINT fk_approval_workflows_submitted_by
    FOREIGN KEY (submitted_by) REFERENCES users(id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_approval_workflows_reviewed_by
    FOREIGN KEY (reviewed_by) REFERENCES users(id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  actor_user_id BIGINT UNSIGNED NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id VARCHAR(120) NULL,
  before_json JSON NULL,
  after_json JSON NULL,
  ip_address VARCHAR(80) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_logs_actor (actor_user_id),
  KEY idx_audit_logs_entity (entity_type, entity_id),
  KEY idx_audit_logs_action (action),
  KEY idx_audit_logs_created_at (created_at),
  CONSTRAINT fk_audit_logs_actor
    FOREIGN KEY (actor_user_id) REFERENCES users(id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Optional demo users:
-- The Node app currently hashes passwords with PBKDF2 and a random salt.
-- Insert users through the app seeding logic or generate password_hash/salt
-- with the same hashing function before inserting manually.
--
-- INSERT INTO users (username, password_hash, salt, role, display_name)
-- VALUES
--   ('employee', '<pbkdf2_sha256_hash>', '<salt>', 'employee', 'Demo Employee'),
--   ('admin', '<pbkdf2_sha256_hash>', '<salt>', 'admin', 'Demo Admin');

