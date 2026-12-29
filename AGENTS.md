# AGENTS.md

`api/` (NestJS server) and `web/` (Next.js client) share this git repo, but each has its own pnpm install: this folder is not a pnpm workspace, so run pnpm from inside the app you change.

## Per-app context

A session started in this folder loads neither app's agent files. Before working in `api/`, read `api/AGENTS.md` and the skills in `api/.agents/skills/` that match the task. Before working in `web/`, read `web/AGENTS.md`.

## Running both

- `docker compose up --build` runs both. Without compose, both apps default to port 3000 and web's browser code expects the api socket.io gateway at `NEXT_PUBLIC_API_URL` (default `http://localhost:4000`): start api with `PORT=4000 pnpm start:dev`.
- api needs PostgreSQL at `DATABASE_URL`. Compose runs it as `db` (`docker compose up --detach db` alone for local dev); without compose, api reads it from `api/.env` (gitignored): `DATABASE_URL="postgresql://postgres:postgres@localhost:5432/postgres"`.
- `NEXT_PUBLIC_API_URL` is inlined into the client bundle at build time, so compose passes it as a build arg and a change needs `--build`. The browser uses it, so it must be a host-reachable URL; the compose hostname `http://api:3000` only works for server-side calls.
- The api gateway sends no CORS headers, so socket.io clients connect with `transports: ["websocket"]` (long-polling fails cross-origin), or the gateway gets a `cors` option.

## Checks

No CI, tests or git hooks exist. Before committing, run `pnpm lint`, `pnpm format` and `pnpm build` in the app you changed.

## Gotchas

- Keep api's `typescript` on 6.x even though web uses 7: `@nestjs/cli` 12 builds with `typescript ~6.0.2`.
