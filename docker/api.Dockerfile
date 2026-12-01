FROM node:24-alpine AS base
WORKDIR /app/api
COPY package.json package-lock.json 2>/dev/null || true
COPY apps/api/package.json ./apps/api/
COPY apps/api/package-lock.json ./apps/api/ 2>/dev/null || true
COPY packages/types ./packages/types
COPY tsconfig.base.json .
RUN npm install --ignore-scripts --no-audit --no-fund

FROM base AS builder
WORKDIR /app/api
COPY apps/api/src ./apps/api/src
COPY apps/api/prisma ./apps/api/prisma
COPY apps/api/nest-cli.json apps/api/tsconfig*.json ./apps/api/ 2>/dev/null || true
RUN npm run build --workspace @medcore/api --if-present || npx nest build -p apps/api

FROM node:24-alpine AS runtime
WORKDIR /app/api
COPY --from=builder /app/api/dist ./dist
COPY --from=base /app/api/node_modules ./node_modules
COPY apps/api/prisma/schema.prisma ./prisma/
RUN npx prisma generate --schema ./prisma/schema.prisma && npx prisma migrate deploy --schema ./prisma/schema.prisma
EXPOSE 4000
CMD ["node", "dist/main.js"]
