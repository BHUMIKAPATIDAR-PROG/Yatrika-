# ---- build the React app ----
FROM node:20-alpine AS client
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci --legacy-peer-deps
COPY frontend ./
RUN npm run build

# ---- API + static client in one image ----
FROM node:20-alpine
ENV NODE_ENV=production SERVE_CLIENT=true PORT=5000
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend ./
COPY --from=client /app/frontend/build /app/frontend/build
EXPOSE 5000
USER node
CMD ["node", "server.js"]
