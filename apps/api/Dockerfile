# Build reproducible de la API. Contexto: raíz del repositorio.
FROM node:24-bookworm-slim AS build
RUN corepack enable
WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY packages/contracts/package.json packages/contracts/package.json
RUN pnpm install --frozen-lockfile --filter @bienestarpro/api...
COPY packages/contracts packages/contracts
COPY apps/api apps/api
RUN pnpm --filter @bienestarpro/contracts build
RUN pnpm --filter @bienestarpro/api build

FROM node:24-bookworm-slim
RUN corepack enable
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app /app
RUN chown -R node:node /app
USER node
EXPOSE 3001
CMD ["node", "apps/api/dist/main.js"]
