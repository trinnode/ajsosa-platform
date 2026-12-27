#!/usr/bin/env sh
set -eu

# Prisma client generation is safe in both preview and production builds.
npm run db:generate

# Preview builds must never migrate or bootstrap against the production database.
# Vercel sets VERCEL_ENV to "production" only for production deployments.
if [ "${VERCEL_ENV:-development}" = "production" ]; then
  npm run db:deploy
  npm run admin:bootstrap
fi

npm run build
