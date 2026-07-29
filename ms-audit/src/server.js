'use strict';

const express = require('express');
const db = require('./db');
const consumer = require('./consumer');

function createServer() {
  const app = express();
  app.use(express.json());

  // CORS simple (útil si el dashboard se sirve desde otro origen).
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  const router = express.Router();

  // ── Health checks (liveness/readiness) ──
  router.get('/health', async (_req, res) => {
    try {
      await db.ping();
      res.json({ status: 'ok', db: 'up', rabbitmq: consumer.isConnected() ? 'up' : 'down' });
    } catch (err) {
      res.status(503).json({ status: 'degraded', db: 'down', error: err.message });
    }
  });

  // ── Listado con paginación + filtros ──
  router.get('/', async (req, res) => {
    try {
      const result = await db.queryEvents({
        entity: req.query.entity,
        action: req.query.action,
        userId: req.query.userId,
        userEmail: req.query.userEmail || req.query.user,
        from: req.query.from,
        to: req.query.to,
        page: req.query.page,
        pageSize: req.query.pageSize,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ── Stream SSE en tiempo real (basado en polling de BD: seguro con múltiples réplicas) ──
  router.get('/stream', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // desactiva buffering en nginx
    res.flushHeaders?.();

    // El cliente puede reanudar desde el último id visto (Last-Event-ID) para no perder eventos.
    let lastId = parseInt(req.headers['last-event-id'] || req.query.lastId || '0', 10);
    if (!lastId || Number.isNaN(lastId)) {
      lastId = await db.maxId().catch(() => 0);
    }

    // Sugerencia de reconexión al navegador.
    res.write('retry: 3000\n\n');
    res.write(`event: ready\ndata: {"lastId":${lastId}}\n\n`);

    let alive = true;
    const poll = async () => {
      if (!alive) return;
      try {
        const rows = await db.eventsSince(lastId, 100);
        for (const row of rows) {
          lastId = row.id;
          res.write(`id: ${row.id}\n`);
          res.write(`event: audit\n`);
          res.write(`data: ${JSON.stringify(row)}\n\n`);
        }
      } catch (err) {
        // no cortamos el stream por un error transitorio de BD
      }
    };

    const pollTimer = setInterval(poll, 1000);
    // Heartbeat como comentario SSE para mantener viva la conexión.
    const beatTimer = setInterval(() => alive && res.write(': keep-alive\n\n'), 15000);
    poll();

    req.on('close', () => {
      alive = false;
      clearInterval(pollTimer);
      clearInterval(beatTimer);
    });
  });

  // ── Detalle de un evento ──
  router.get('/:id', async (req, res) => {
    try {
      const row = await db.getById(req.params.id);
      if (!row) return res.status(404).json({ error: 'no encontrado' });
      res.json(row);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Montado bajo /api/audit para coincidir con el Ingress (sin reescritura de ruta).
  app.use('/api/audit', router);

  // Alias de health en la raíz (por si el probe apunta a "/").
  app.get('/', (_req, res) => res.json({ service: 'ms-audit', ok: true }));

  return app;
}

module.exports = { createServer };
