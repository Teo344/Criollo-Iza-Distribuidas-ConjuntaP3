-- Crea la base de datos de auditoría además de la principal (POSTGRES_DB=cavalocal).
-- Idempotente: sólo la crea si no existe.
SELECT 'CREATE DATABASE audit'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'audit')\gexec
