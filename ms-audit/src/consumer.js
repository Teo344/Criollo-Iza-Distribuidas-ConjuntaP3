'use strict';

const amqp = require('amqplib');
const config = require('./config');
const db = require('./db');

const VALID_ENTITIES = ['wine', 'establishment', 'user', 'reservation', 'payment'];
const VALID_ACTIONS = ['created', 'updated', 'deleted'];

let channelRef = null;
let connRef = null;
let closed = false;

/** Valida el contrato mínimo del evento. Devuelve null si es válido, o un motivo. */
function validate(evt) {
  if (!evt || typeof evt !== 'object') return 'no es un objeto';
  if (!VALID_ENTITIES.includes(evt.entity)) return `entity inválida: ${evt.entity}`;
  if (!VALID_ACTIONS.includes(evt.action)) return `action inválida: ${evt.action}`;
  if (evt.data && typeof evt.data !== 'object') return 'data debe ser objeto';
  return null;
}

/**
 * Consumidor robusto:
 *  - Reintenta la conexión si RabbitMQ no está listo.
 *  - ACK manual: sólo confirma tras persistir en Postgres.
 *  - Cola única durable => consumo competitivo entre réplicas (sin duplicados).
 *  - Mensaje inválido => nack sin requeue (se descarta y se loguea).
 *  - Error de BD => nack con requeue (se reintenta).
 */
async function start() {
  while (!closed) {
    try {
      const connection = await amqp.connect(config.rabbitmqUrl);
      connRef = connection;
      connection.on('error', (e) => console.warn('[amqp] error:', e.message));
      connection.on('close', () => {
        channelRef = null;
        if (!closed) {
          console.warn('[amqp] conexión cerrada, reintentando en 3s...');
          setTimeout(start, 3000);
        }
      });

      const channel = await connection.createChannel();
      channelRef = channel;
      await channel.assertExchange(config.exchange, 'topic', { durable: true });
      await channel.assertQueue(config.queue, { durable: true });
      await channel.bindQueue(config.queue, config.exchange, config.bindingKey);
      await channel.prefetch(config.prefetch);

      console.log(
        `[amqp] consumiendo cola "${config.queue}" (exchange "${config.exchange}", key "${config.bindingKey}")`,
      );

      await channel.consume(
        config.queue,
        async (msg) => {
          if (!msg) return;
          let evt;
          try {
            evt = JSON.parse(msg.content.toString());
          } catch (err) {
            console.warn('[amqp] mensaje no-JSON, descartado:', err.message);
            channel.nack(msg, false, false);
            return;
          }

          const invalid = validate(evt);
          if (invalid) {
            console.warn('[amqp] evento inválido, descartado:', invalid);
            channel.nack(msg, false, false);
            return;
          }

          try {
            const saved = await db.insertEvent(evt);
            channel.ack(msg); // confirma sólo tras persistir
            console.log(`[audit] +${saved.id} ${saved.entity}.${saved.action} (${saved.user_email || 'anon'})`);
          } catch (err) {
            console.error('[audit] error persistiendo, requeue:', err.message);
            channel.nack(msg, false, true); // reintentar
          }
        },
        { noAck: false },
      );

      return; // conectado y consumiendo
    } catch (err) {
      console.warn(`[amqp] RabbitMQ no disponible: ${err.message}. Reintentando en 3s...`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

function isConnected() {
  return channelRef != null;
}

async function stop() {
  closed = true;
  try {
    await channelRef?.close();
  } catch (_) {}
  try {
    await connRef?.close();
  } catch (_) {}
}

module.exports = { start, isConnected, stop };
