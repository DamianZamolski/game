FROM node:lts-alpine AS base
WORKDIR /app

FROM base AS build
COPY --from=ghcr.io/pnpm/pnpm:alpine /opt/pnpm /opt/pnpm
RUN for bin in pnpm pn pnpx pnx; do ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin"; done
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY api/package.json api/
COPY shared/package.json shared/
RUN pnpm install --frozen-lockfile --filter api...
COPY api api
COPY shared shared
COPY tsconfig.base.json ./
RUN pnpm --filter api... build && pnpm deploy --filter api --prod --legacy /prod/api

FROM base
COPY --from=build /prod/api ./
EXPOSE 3000
USER node
CMD ["node", "dist/main.js"]
