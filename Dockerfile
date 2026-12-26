FROM node:26.15.1-alpine AS base
WORKDIR /app
RUN apk add --no-cache libc6-compat

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS builder
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ARG BETTER_AUTH_SECRET=build-only-secret-not-for-runtime
ARG BETTER_AUTH_URL=http://localhost:3000
ARG DATABASE_URL=postgresql://build:build@localhost:5432/build
ARG ATTENDANCE_CODE_PEPPER=build-only-pepper-not-for-runtime
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV BETTER_AUTH_SECRET=$BETTER_AUTH_SECRET
ENV BETTER_AUTH_URL=$BETTER_AUTH_URL
ENV DATABASE_URL=$DATABASE_URL
ENV ATTENDANCE_CODE_PEPPER=$ATTENDANCE_CODE_PEPPER
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate
RUN npm run build

FROM base AS migrator
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./package.json
COPY prisma ./prisma
CMD ["npx", "prisma", "migrate", "deploy"]

FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
ENV PORT=3000
CMD ["node", "server.js"]

FROM deps AS worker-builder
ARG DATABASE_URL=postgresql://build:build@localhost:5432/build
ENV DATABASE_URL=$DATABASE_URL
COPY . .
RUN npx prisma generate
RUN npx tsc scripts/deliver-email-outbox.ts src/lib/prisma.ts src/lib/mailer.ts src/server/notifications/retry.ts src/server/elections/close-expired.ts --outDir /tmp/worker-dist --module commonjs --moduleResolution node --target ES2022 --esModuleInterop --skipLibCheck --types node
RUN npm prune --omit=dev

FROM base AS email-worker
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
COPY --from=worker-builder /app/node_modules ./node_modules
COPY --from=worker-builder /tmp/worker-dist ./dist
USER nextjs
CMD ["node", "dist/scripts/deliver-email-outbox.js"]
