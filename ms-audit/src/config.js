'use strict';

// Configuración por variables de entorno (inyectadas vía ConfigMap/Secret en K8s).
module.exports = {
  port: parseInt(process.env.PORT || '4000', 10),
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://postgres:postgres@localhost:5432/audit',
  rabbitmqUrl:
    process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672',
  // El exchange y binding deben coincidir con lo que publica el backend.
  exchange: process.env.RABBITMQ_EXCHANGE || 'audit.events',
  queue: process.env.RABBITMQ_QUEUE || 'audit_queue',
  // Comillas importantes en .env para que "#" no se trunque.
  bindingKey: process.env.RABBITMQ_BINDING_KEY || 'audit.#',
  prefetch: parseInt(process.env.RABBITMQ_PREFETCH || '10', 10),
};
