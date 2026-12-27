# The team backend (backend/server).
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY backend/server/package.json backend/server/package-lock.json ./
RUN npm ci --omit=dev
COPY backend/server/ ./
# Certificate keys are created here on first use and kept in a volume.
RUN mkdir -p keys && chown node:node keys
USER node
EXPOSE 3000
CMD ["sh", "-c", "node db/init.js && exec node server.js"]
