FROM node:24-bookworm-slim AS manifests
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/

FROM manifests AS build
RUN npm ci --no-audit --no-fund
COPY server ./server
COPY client ./client
RUN npm test && npm run build

FROM manifests AS dependencies
RUN npm ci --workspace=server --omit=dev --no-audit --no-fund

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3100
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=dependencies /app/server ./server
COPY server/*.js ./server/
COPY --from=build /app/client/dist ./client/dist
USER node
EXPOSE 3100
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "server/index.js"]
