FROM node:22-bookworm-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
FROM base AS server
RUN npm run build && npm prune --omit=dev
CMD ["npm", "start"]

FROM base AS client
CMD ["npm", "start"]
