# CavaLocal — Backend NestJS
FROM node:20-alpine AS build
# Los engines de Prisma necesitan openssl para cargar en Alpine (musl).
RUN apk add --no-cache openssl
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY prisma ./prisma
RUN npx prisma generate
COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN npm run build

FROM node:20-alpine AS runtime
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
# Se copia node_modules completo del stage de build (ya trae el cliente de Prisma
# generado) para no volver a correr `npm install`/postinstall en este stage.
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY package*.json ./

EXPOSE 3001
CMD ["node", "dist/main"]
