FROM node:lts-alpine AS base
WORKDIR /app
COPY --from=ghcr.io/pnpm/pnpm:alpine /opt/pnpm /opt/pnpm
RUN for bin in pnpm pn pnpx pnx; do ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin"; done

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY web/package.json web/
COPY shared/package.json shared/
RUN pnpm install --frozen-lockfile --filter web...
COPY web web
COPY shared shared
COPY tsconfig.base.json ./
ARG NEXT_PUBLIC_API_URL
RUN pnpm --filter web... build

FROM base
COPY --from=build --chown=node:node /app/web/.next/standalone .
COPY --from=build --chown=node:node /app/web/.next/static ./web/.next/static
RUN mkdir web/data && chown node:node web/data
ENV HOSTNAME=0.0.0.0
EXPOSE 3000
USER node
CMD ["node", "web/server.js"]
