FROM node:24-alpine AS builder
WORKDIR /app/web
COPY apps/web/package.json ./
COPY apps/web/package-lock.json 2>/dev/null || true
COPY apps/web/.env.local* ./ 2>/dev/null || true
COPY packages/types ./packages/types
COPY tsconfig.base.json .
RUN npm install --ignore-scripts --no-audit --no-fund
COPY apps/web/src ./src
COPY apps/web/public ./public 2>/dev/null || true
COPY apps/web/next.config.ts apps/web/tailwind.config.ts apps/web/postcss.config.js apps/web/tsconfig.json ./
RUN npm run build

FROM node:24-alpine AS runtime
WORKDIR /app/web
COPY --from=builder /app/web/.next ./.next
COPY --from=builder /app/web/package.json ./
RUN npm install --omit=dev --ignore-scripts --no-audit --no-fund
ENV HOSTNAME 0.0.0.0
CMD ["npm", "start", "-p", "3000"]
