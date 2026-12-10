FROM node:24.24.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-fund --no-audit
COPY src/ ./src/
COPY LICENSE ./
COPY third-party/ ./third-party/

USER node
EXPOSE 8080
CMD ["node", "src/main.js"]
