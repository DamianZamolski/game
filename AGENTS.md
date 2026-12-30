# AGENTS.md

`api/` (NestJS server), `web/` (Next.js client) and `shared/` (`@game/shared`: Zod schemas and socket.io event types for both) form one pnpm workspace with a single lockfile at the root. Run `pnpm install` at the root and each package's scripts from inside its folder.

## Per-app context

A session started in this folder loads neither app's agent files. Before working in `api/`, read `api/AGENTS.md` and the skills in `api/.agents/skills/` that match the task. Before working in `web/`, read `web/AGENTS.md`.

## Shared package

- api and web consume `shared/` as built `dist/` (gitignored), because api's `tsc` only compiles files under `api/src`. After cloning or editing `shared/src`, run `pnpm build` in `shared/` (`pnpm dev` watches) before building or starting api or web.
- api imports the schemas at runtime and validates client→server payloads with `StandardSchemaValidationPipe`; web imports `shared` with `import type` only, which keeps Zod out of the browser bundle.
- Both Dockerfiles build with the repo root as context, so their `COPY` paths start at the root.

## Running both

- `docker compose up --build` runs both. Without compose, both apps default to port 3000 and web's browser code expects the api socket.io gateway at `NEXT_PUBLIC_API_URL` (default `http://localhost:4000`): start api with `PORT=4000 pnpm start:dev`.
- api needs PostgreSQL at `DATABASE_URL`. Compose runs it as `db` (`docker compose up --detach db` alone for local dev); without compose, api reads it from `api/.env` (gitignored): `DATABASE_URL="postgresql://postgres:postgres@localhost:5432/postgres"`.
- `NEXT_PUBLIC_API_URL` is inlined into the client bundle at build time, so compose passes it as a build arg and a change needs `--build`. The browser uses it, so it must be a host-reachable URL; the compose hostname `http://api:3000` only works for server-side calls.
- The api gateway sends no CORS headers, so socket.io clients connect with `transports: ["websocket"]` (long-polling fails cross-origin), or the gateway gets a `cors` option.

## Checks

No CI, tests or git hooks exist. Before committing, run `pnpm lint`, `pnpm format` and `pnpm build` in the app you changed.

Shared configs live at the root. Every tsconfig extends `tsconfig.base.json`, and web's `.oxlintrc.json` extends the root one. api has no oxlint or oxfmt config of its own: both tools look upward and find the root files, and web relies on that for oxfmt too. Put package-specific settings in the package's own config, and root-level `ignorePatterns` start with the package folder (`api/src/generated`). Because web's tsconfig uses `extends`, `next build` no longer adds or corrects its settings.

## Gotchas

- Keep api's and shared's `typescript` on 6.x even though web uses 7: `@nestjs/cli` 12 builds with `typescript ~6.0.2`, and shared's `.d.ts` output must type-check under both.
