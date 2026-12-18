FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server.js rag.js materials.json ./
COPY public public
USER node
CMD ["node", "server.js"]
