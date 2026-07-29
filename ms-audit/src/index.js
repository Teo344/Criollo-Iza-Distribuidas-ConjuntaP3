'use strict';

const config = require('./config');
const db = require('./db');
const consumer = require('./consumer');
const { createServer } = require('./server');

async function main() {
  // 1) BD lista (crea tabla, reintenta si Postgres aún no arranca).
  await db.init();

  // 2) API REST + SSE.
  const app = createServer();
  const server = app.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(`[ms-audit] API REST + SSE en http://0.0.0.0:${config.port}/api/audit`);
  });

  // 3) Consumidor de RabbitMQ (ACK manual). Arranca en segundo plano y reintenta.
  consumer.start().catch((err) => {
    // eslint-disable-next-line no-console
    console.error('[ms-audit] fallo iniciando consumidor:', err.message);
  });

  // Apagado ordenado.
  const shutdown = async () => {
    // eslint-disable-next-line no-console
    console.log('[ms-audit] apagando...');
    await consumer.stop();
    server.close();
    await db.pool.end().catch(() => {});
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[ms-audit] error fatal:', err);
  process.exit(1);
});
