# One image for hosting platforms (SnapDeploy, Render): the website is built first, then served by the backend.
FROM node:24-alpine AS web
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY packages/shared packages/shared
RUN npm ci
COPY apps/web apps/web
RUN npm run build --workspace=@vacuum/web

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production WEBSITE_DIR=/app/website TRUST_PROXY=1
COPY backend/server/package.json backend/server/package-lock.json ./
RUN npm ci --omit=dev
COPY backend/server/ ./
COPY --from=web /repo/apps/web/dist ./website
RUN mkdir -p keys && chown node:node keys
EXPOSE 3000
USER node
# Render gives the port in PORT. The tables are created or updated at every start.
CMD ["sh", "-c", "node db/init.js && if [ \"$SAMPLE_EXPERTS\" = true ]; then node db/sampleExperts.js || true; fi && exec node server.js"]
