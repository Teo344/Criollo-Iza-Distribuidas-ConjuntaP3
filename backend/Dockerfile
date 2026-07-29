# ── Backend CavaLocal (NestJS + Prisma) ──
FROM node:20-bookworm-slim

WORKDIR /app

# openssl para Prisma; toolchain por si bcrypt necesita compilar.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

# Dependencias (incluye dev: se usan ts-node/prisma para migrate + seed en runtime)
COPY package*.json ./
RUN npm install

# Generar cliente Prisma
COPY prisma ./prisma
RUN npx prisma generate

# Código y build
COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3001
EXPOSE 3001

# Al arrancar: aplica migraciones, siembra datos (idempotente/best-effort) y levanta la API.
CMD ["sh", "-c", "npx prisma migrate deploy && (npx prisma db seed || echo 'seed omitido') && node dist/src/main.js"]
