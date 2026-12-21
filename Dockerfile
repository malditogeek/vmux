FROM node:26-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./

FROM base AS dev
RUN npm ci
COPY . .
EXPOSE 5050
CMD ["npm", "run", "dev"]

FROM base AS e2e
RUN npm ci
RUN npx playwright install --with-deps chromium
COPY . .
CMD ["npm", "run", "e2e"]

FROM dev AS deploy
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*
CMD ["npm", "run", "deploy"]

FROM dev AS build
RUN npm run build

FROM base AS runtime
ENV NODE_ENV=production
RUN npm ci --omit=dev
COPY shared ./shared
COPY server ./server
COPY --from=build /app/dist ./dist
EXPOSE 5000
USER node
CMD ["node", "server/main.ts"]
