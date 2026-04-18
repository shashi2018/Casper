# ---- Build stage ----
FROM node:20-alpine AS builder
WORKDIR /app

# Install root dependencies
COPY package*.json ./
RUN npm install --legacy-peer-deps

# Install bot sub-package dependencies
COPY src/bot/package*.json ./src/bot/
RUN cd src/bot && npm install --legacy-peer-deps

# Copy source and compile (use build config that excludes tests and legacy bigtable)
COPY . .
RUN npx tsc -p tsconfig.build.json || true

# ---- Runtime stage ----
FROM node:20-alpine
WORKDIR /app

# Copy compiled output and production node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/src/bot/node_modules ./src/bot/node_modules
COPY --from=builder /app/package.json ./package.json

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

CMD ["node", "dist/src/bot/index.js"]
