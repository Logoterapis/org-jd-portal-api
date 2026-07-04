const { pool } = require('../db/pool');
const { resources } = require('../db/resources');
const { asyncHandler } = require('../utils/async-handler');
const { badRequest, forbidden, notFound } = require('../utils/http-error');
const { hashPassword } = require('../utils/password');

const RESERVED_QUERY_KEYS = new Set(['limit', 'offset', 'q', 'sort', 'order']);

function quoteId(value) {
  if (!/^[A-Za-z0-9_]+$/.test(value)) {
    throw badRequest(`Invalid SQL identifier: ${value}`);
  }
  return `\`${value}\``;
}

function columnsSql(columns) {
  return columns.map(quoteId).join(', ');
}

function serializeRow(config, row) {
  if (!row) {
    return null;
  }

  const jsonColumns = new Set(config.jsonColumns || []);
  const output = {};

  for (const column of config.selectColumns) {
    const value = row[column];

    if (jsonColumns.has(column) && typeof value === 'string') {
      try {
        output[column] = JSON.parse(value);
      } catch (_err) {
        output[column] = value;
      }
    } else {
      output[column] = value;
    }
  }

  return output;
}

function normalizeJsonValue(config, column, value) {
  if ((config.jsonColumns || []).includes(column) && value !== null && typeof value !== 'string') {
    return JSON.stringify(value);
  }

  return value;
}

function assertRequired(config, body) {
  const missing = (config.requiredOnCreate || []).filter((column) => {
    return body[column] === undefined || body[column] === null || body[column] === '';
  });

  if (missing.length) {
    throw badRequest('Missing required fields', { fields: missing });
  }
}

function buildPayload(config, body, { creating }) {
  const columns = [];
  const values = [];
  const allowed = new Set(config.writableColumns);

  for (const column of config.writableColumns) {
    if (body[column] === undefined) {
      continue;
    }

    if (config.autoIncrement && creating && column === config.pk) {
      continue;
    }

    if (config.table === 'users' && column === 'password') {
      const { hash, salt } = hashPassword(body.password);
      columns.push('password_hash', 'salt');
      values.push(hash, salt);
      continue;
    }

    if (!allowed.has(column)) {
      continue;
    }

    columns.push(column);
    values.push(normalizeJsonValue(config, column, body[column]));
  }

  return { columns, values };
}

function buildWhere(config, query) {
  const clauses = [];
  const values = [];
  const searchable = new Set(config.searchColumns || []);
  const selectable = new Set(config.selectColumns || []);

  for (const [key, value] of Object.entries(query)) {
    if (RESERVED_QUERY_KEYS.has(key) || value === undefined || value === '') {
      continue;
    }

    if (!selectable.has(key)) {
      continue;
    }

    clauses.push(`${quoteId(key)} = ?`);
    values.push(value);
  }

  if (query.q && searchable.size) {
    const qClauses = [...searchable].map((column) => `CAST(${quoteId(column)} AS CHAR) LIKE ?`);
    clauses.push(`(${qClauses.join(' OR ')})`);
    values.push(...[...searchable].map(() => `%${query.q}%`));
  }

  return {
    sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    values
  };
}

async function fetchOne(db, config, idValue) {
  const [rows] = await db.execute(
    `SELECT ${columnsSql(config.selectColumns)}
     FROM ${quoteId(config.table)}
     WHERE ${quoteId(config.pk)} = ?
     LIMIT 1`,
    [idValue]
  );

  return serializeRow(config, rows[0]);
}

async function writeAudit(db, req, config, action, entityId, before, after) {
  if (config.table === 'audit_logs') {
    return;
  }

  await db.execute(
    `INSERT INTO audit_logs
       (actor_user_id, action, entity_type, entity_id, before_json, after_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      req.user ? req.user.id : null,
      action,
      config.entityType,
      entityId === undefined || entityId === null ? null : String(entityId),
      before ? JSON.stringify(before) : null,
      after ? JSON.stringify(after) : null,
      req.ip
    ]
  );
}

function loadResource(req, _res, next) {
  const config = resources[req.params.resource];

  if (!config) {
    throw notFound(`Resource ${req.params.resource} not found`);
  }

  req.resourceConfig = config;
  next();
}

function authorizeResource(req, _res, next) {
  const config = req.resourceConfig;

  if (config.adminOnly && req.user.role !== 'admin') {
    throw forbidden('Admin role required for this resource');
  }

  if (req.method !== 'GET' && req.user.role !== 'admin') {
    throw forbidden('Admin role required for write operations');
  }

  next();
}

const list = asyncHandler(async (req, res) => {
  const config = req.resourceConfig;
  const limit = Math.min(Math.max(Number(req.query.limit || 50), 1), 200);
  const offset = Math.max(Number(req.query.offset || 0), 0);
  const sort = config.selectColumns.includes(req.query.sort) ? req.query.sort : config.pk;
  const order = String(req.query.order || 'ASC').toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
  const where = buildWhere(config, req.query);

  const [rows] = await pool.execute(
    `SELECT ${columnsSql(config.selectColumns)}
     FROM ${quoteId(config.table)}
     ${where.sql}
     ORDER BY ${quoteId(sort)} ${order}
     LIMIT ? OFFSET ?`,
    [...where.values, limit, offset]
  );

  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total
     FROM ${quoteId(config.table)}
     ${where.sql}`,
    where.values
  );

  res.json({
    success: true,
    data: rows.map((row) => serializeRow(config, row)),
    meta: {
      total: Number(countRows[0].total),
      limit,
      offset
    }
  });
});

const getById = asyncHandler(async (req, res) => {
  const row = await fetchOne(pool, req.resourceConfig, req.params.id);

  if (!row) {
    throw notFound(`${req.resourceConfig.entityType} not found`);
  }

  res.json({
    success: true,
    data: row
  });
});

const create = asyncHandler(async (req, res) => {
  const config = req.resourceConfig;
  assertRequired(config, req.body);

  const { columns, values } = buildPayload(config, req.body, { creating: true });

  if (!columns.length) {
    throw badRequest('No writable fields provided');
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [result] = await connection.execute(
      `INSERT INTO ${quoteId(config.table)} (${columnsSql(columns)})
       VALUES (${columns.map(() => '?').join(', ')})`,
      values
    );

    const idValue = config.autoIncrement ? result.insertId : req.body[config.pk];
    const created = await fetchOne(connection, config, idValue);

    await writeAudit(connection, req, config, 'create', idValue, null, created);
    await connection.commit();

    res.status(201).json({
      success: true,
      data: created
    });
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
});

const update = asyncHandler(async (req, res) => {
  const config = req.resourceConfig;
  const before = await fetchOne(pool, config, req.params.id);

  if (!before) {
    throw notFound(`${config.entityType} not found`);
  }

  const { columns, values } = buildPayload(config, req.body, { creating: false });

  if (!columns.length) {
    throw badRequest('No writable fields provided');
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    await connection.execute(
      `UPDATE ${quoteId(config.table)}
       SET ${columns.map((column) => `${quoteId(column)} = ?`).join(', ')}
       WHERE ${quoteId(config.pk)} = ?`,
      [...values, req.params.id]
    );

    const after = await fetchOne(connection, config, req.params.id);

    await writeAudit(connection, req, config, 'update', req.params.id, before, after);
    await connection.commit();

    res.json({
      success: true,
      data: after
    });
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
});

const remove = asyncHandler(async (req, res) => {
  const config = req.resourceConfig;
  const before = await fetchOne(pool, config, req.params.id);

  if (!before) {
    throw notFound(`${config.entityType} not found`);
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    await connection.execute(`DELETE FROM ${quoteId(config.table)} WHERE ${quoteId(config.pk)} = ?`, [req.params.id]);
    await writeAudit(connection, req, config, 'delete', req.params.id, before, null);
    await connection.commit();

    res.json({
      success: true,
      data: before
    });
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
});

module.exports = { loadResource, authorizeResource, list, getById, create, update, remove };
