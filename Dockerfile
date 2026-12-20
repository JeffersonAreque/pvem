FROM node:22-alpine AS construccion
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=construccion /app/dist ./dist
COPY migraciones ./migraciones
COPY publico ./publico
USER node
EXPOSE 3000
CMD ["sh", "-c", "node dist/scripts/migrar.js && node dist/servidor.js"]
