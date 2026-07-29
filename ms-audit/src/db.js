'use strict';

const { Pool } = require('pg');
const config = require('./config');

const pool = new Pool({ connectionString: config.databaseUrl });

pool.on('error', (err) => {
  // eslint-disable-next-line no-console
  console.error('[db] error inesperado en el pool:', err.message);
});

/** Crea la tabla de auditoría si no existe. Reintenta hasta que Postgres esté listo. */
async function init() {
  const ddl = `
    CREATE TABLE IF NOT EXISTS audit_log (
      id          BIGSERIAL PRIMARY KEY,
      entity      TEXT NOT NULL,
      action      TEXT NOT NULL,
      user_id     TEXT,
      user_email  TEXT,
      event_ts    TIMESTAMPTZ NOT NULL,
      data        JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_log (entity);
    CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_log (action);
    CREATE INDEX IF NOT EXISTS idx_audit_user   ON audit_log (user_email);
    CREATE INDEX IF NOT EXISTS idx_audit_ts     ON audit_log (event_ts DESC);
  `;
  for (let attempt = 1; ; attempt++) {
    try {
      await pool.query(ddl);
      // eslint-disable-next-line no-console
      console.log('[db] tabla audit_log lista.');
      return;
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn(`[db] Postgres no disponible (intento ${attempt}): ${err.message}`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

/** Inserta un evento de auditoría y devuelve la fila creada. */
async function insertEvent(evt) {
  const q = `
    INSERT INTO audit_log (entity, action, user_id, user_email, event_ts, data)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING id, entity, action, user_id, user_email, event_ts, data, created_at;
  `;
  const params = [
    evt.entity,
    evt.action,
    evt.userId || null,
    evt.userEmail || null,
    evt.timestamp ? new Date(evt.timestamp) : new Date(),
    evt.data || {},
  ];
  const { rows } = await pool.query(q, params);
  return rows[0];
}

/** Consulta paginada con filtros. */
async function queryEvents(filters) {
  const where = [];
  const params = [];
  const add = (cond, val) => {
    params.push(val);
    where.push(cond.replace('$?', `$${params.length}`));
  };

  if (filters.entity) add('entity = $?', filters.entity);
  if (filters.action) add('action = $?', filters.action);
  if (filters.userId) add('user_id = $?', filters.userId);
  if (filters.userEmail) add('user_email ILIKE $?', `%${filters.userEmail}%`);
  if (filters.from) add('event_ts >= $?', new Date(filters.from));
  if (filters.to) add('event_ts <= $?', new Date(filters.to));
  if (filters.sinceId) add('id > $?', filters.sinceId);

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const page = Math.max(1, parseInt(filters.page || '1', 10));
  const pageSize = Math.min(200, Math.max(1, parseInt(filters.pageSize || '25', 10)));
  const offset = (page - 1) * pageSize;

  const totalRes = await pool.query(`SELECT COUNT(*)::int AS total FROM audit_log ${whereSql}`, params);
  const total = totalRes.rows[0].total;

  const listParams = params.slice();
  listParams.push(pageSize, offset);
  const listRes = await pool.query(
    `SELECT id, entity, action, user_id, user_email, event_ts, data, created_at
     FROM audit_log ${whereSql}
     ORDER BY id DESC
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams,
  );

  return { items: listRes.rows.map(mapRow), total, page, pageSize };
}

/** Filas nuevas para el stream SSE (orden ascendente). */
async function eventsSince(sinceId, limit = 50) {
  const { rows } = await pool.query(
    `SELECT id, entity, action, user_id, user_email, event_ts, data, created_at
     FROM audit_log
     WHERE id > $1
     ORDER BY id ASC
     LIMIT $2`,
    [sinceId, limit],
  );
  return rows.map(mapRow);
}

async function getById(id) {
  const { rows } = await pool.query(
    `SELECT id, entity, action, user_id, user_email, event_ts, data, created_at
     FROM audit_log WHERE id = $1`,
    [id],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

async function maxId() {
  const { rows } = await pool.query('SELECT COALESCE(MAX(id), 0)::int AS m FROM audit_log');
  return rows[0].m;
}

async function ping() {
  await pool.query('SELECT 1');
  return true;
}

function mapRow(r) {
  return {
    id: Number(r.id),
    entity: r.entity,
    action: r.action,
    userId: r.user_id,
    userEmail: r.user_email,
    timestamp: r.event_ts,
    data: r.data,
    createdAt: r.created_at,
  };
}

module.exports = { init, insertEvent, queryEvents, eventsSince, getById, maxId, ping, pool };
