FROM node:lts-alpine AS base
WORKDIR /app
COPY --from=ghcr.io/pnpm/pnpm:alpine /opt/pnpm /opt/pnpm
RUN for bin in pnpm pn pnpx pnx; do ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin"; done

FROM base AS build
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG NEXT_PUBLIC_NEST_URL
RUN pnpm build

FROM base
COPY --from=build --chown=node:node /app/.next/standalone .
COPY --from=build --chown=node:node /app/.next/static ./.next/static
RUN mkdir data && chown node:node data
ENV HOSTNAME=0.0.0.0
EXPOSE 3000
USER node
CMD ["node", "server.js"]
