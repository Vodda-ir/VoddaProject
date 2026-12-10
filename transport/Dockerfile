# transport/Dockerfile — سامانه رهگیری واردات خودرو (دمو موقت روی demo.vodda.ir)
# بیلد روی خود سرور توسط ops/deploy/server-build-deploy.sh انجام می‌شود.
# Base: node:24-slim (glibc) — node:sqlite داخلی Node و اجرای TS با type-stripping

FROM node:24-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN (npm ci --legacy-peer-deps --no-audit --no-fund || npm install --legacy-peer-deps --no-audit --no-fund)
COPY . .
RUN npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3425 \
    HOSTNAME=0.0.0.0 \
    DATA_DIR=/app/data
# فقط وابستگی‌های زمان اجرا (express + dotenv) — vite صرفاً در dev لازم است
COPY package.prod.json ./package.json
RUN npm install --omit=dev --no-audit --no-fund --legacy-peer-deps && npm cache clean --force
COPY --from=builder /app/dist ./dist
COPY server.ts ./
COPY server ./server
COPY src/shared/persian.ts ./src/shared/persian.ts
COPY src/types.ts ./src/types.ts
EXPOSE 3425
CMD ["node", "server.ts"]
