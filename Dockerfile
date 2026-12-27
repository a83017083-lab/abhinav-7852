# Multi-stage production build for Project Titan OS (Portfolio + Admin Console + Express API + PostgreSQL)
FROM node:22-alpine AS builder
WORKDIR /app

# Install root dependencies (legacy-peer-deps for React 19 / Vite 8 compatibility)
COPY package.json package-lock.json* ./
RUN npm ci --legacy-peer-deps || npm install --legacy-peer-deps

# Install admin-app dependencies
COPY admin-app/package.json admin-app/package-lock.json* ./admin-app/
RUN npm --prefix admin-app ci || npm --prefix admin-app install

# Copy full source and build both frontends
COPY . .
RUN npm run build && npm --prefix admin-app run build

# Production runtime image
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

# Create non-root runtime user
RUN addgroup -S titan && adduser -S titan -G titan

# Copy dependencies and built artifacts from builder
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/admin-app/dist ./admin-app/dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/src ./src
COPY --from=builder /app/docs/migrations ./docs/migrations
COPY --from=builder /app/firebase-applet-config.json* ./

RUN mkdir -p /app/.data && chown -R titan:titan /app/.data
USER titan

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT:-3000}/api/health || exit 1

# Run migrations idempotently before starting server (requires SQL_* env vars)
CMD ["sh", "-c", "npx tsx src/db/migrate.ts && exec npx tsx server.ts"]
