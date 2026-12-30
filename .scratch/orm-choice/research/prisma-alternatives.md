As of 2026-12-30

# Research: Prisma 7 alternatives for the NestJS api (jsonb match state, action log, concurrent moves)

## Question

`api/` is NestJS 12 (ESM, `"type": "module"`, TypeScript 6.x). It uses Prisma 7.10.1 with the `prisma-client` generator (output `src/generated/prisma`), `@prisma/adapter-pg` and `prisma7.config.ts`, on PostgreSQL via compose. `api/prisma/schema.prisma` has **no models**, so switching now costs almost nothing. The planned data is:
- match state as `jsonb`, written after every move;
- an append-only action log;
- lobby rooms and players;
- concurrent moves that must write correctly (`../../lobby-architecture/research/service-split.md`).

Which current alternatives are worth using, how do they compare on the criteria that matter here, what does Prisma 7 cost or lack, and what should this project use?

**Short answer: switch now to Drizzle ORM v1 (`drizzle-orm@rc`, pinned to an exact version) on `pg`, through Nest's first-party `@nestjs/drizzle`.**

Why it fits this project:
- Nest ships a package for it (`@nestjs/drizzle`). Nest's docs also have a Prisma 7 chapter matching the current setup (driver adapter, ESM client, `prisma-client` generator), but "Prisma has no Nest-specific package": you write the `PrismaService` wrapper yourself. [direct] [Nest: Prisma](https://docs.nestjs.com/data/prisma.md) Both are documented, so this criterion is a small edge for Drizzle, not a gap for Prisma [interp].
- There is no codegen step: types come from TypeScript table definitions. That removes `prisma generate` from `build` and `start:dev`, the gitignored generated client, and the Prisma `allowBuilds` entries.
- A `jsonb` column takes a Zod-inferred type with `.$type<T>()`. `drizzle-orm/zod` accepts a Zod schema that overrides a column, so the Zod schemas in `shared/` can drive the match-state column.
- It has row locks (`.for('update' | 'no key update' | 'share' | 'key share', { noWait | skipLocked })`), transactions with isolation levels and savepoints, and a parameterized `sql` escape hatch.
- Migrations are generated and committed as SQL files.

**Main risks:**
- Drizzle v1 is still a release candidate: `1.0.0-rc.6` (2026-11-20), while npm `latest` is `0.45.4`.
- `@nestjs/drizzle` is at `0.0.2`.

**Why not stay on Prisma 7:** Prisma 8.0.1 went GA on 2026-12-22. Its upgrade guide says moving from 7 to 8 means you "rewrite every query". Prisma 7 gets fixes for 18 months, and its client still has no `FOR UPDATE`. With zero models, staying on 7 only postpones a forced rewrite.

**Runner-up:** Kysely (stable `0.29.10`, zero dependencies, `forUpdate()`), if you would rather write SQL with your own migrations and type definitions. It has no first-party Nest integration and no migration generation.

Evidence labels: **[direct]** means the source says or shows it. **[interp]** means my reading of the source. **[inference]** means my own reasoning. **[unverified]** means I could not confirm it from a primary source.

---

## 1. What is current and maintained (npm and GitHub, checked 2026-12-30)

| Package | npm `latest` (other tags) | Latest release date | Signal |
|---|---|---|---|
| `drizzle-orm` | `0.45.4`; `rc` = `1.0.0-rc.6` | rc.6: 2026-11-20; 0.45.4: 2026-10-08 | [direct] [dist-tags](https://registry.npmjs.org/-/package/drizzle-orm/dist-tags), [releases](https://api.github.com/repos/drizzle-team/drizzle-orm/releases?per_page=6). Dozens of feature-branch tags on 1.0.0-beta/rc builds; rc.4 → rc.6 in Jun–Nov 2026 [direct, same]. v1 has no stable date [direct] [upgrade-v1](https://orm.drizzle.team/docs/upgrade-v1) |
| `drizzle-kit` | `0.31.11`; `rc` = `1.0.0-rc.6` | 0.31.11: 2026-09-21 | [direct] [dist-tags](https://registry.npmjs.org/-/package/drizzle-kit/dist-tags), [releases](https://api.github.com/repos/drizzle-team/drizzle-orm/releases?per_page=6) |
| `@nestjs/drizzle` | `0.0.2` | 2026-10-12 (package created 2026-09-23) | [direct] [registry](https://registry.npmjs.org/@nestjs/drizzle) |
| `kysely` | `0.29.10`; `next` = `0.30.0-beta.3`; `release-0.28` = `0.28.21` | 2026-12-17 | [direct] [registry](https://registry.npmjs.org/kysely), [releases](https://api.github.com/repos/kysely-org/kysely/releases?per_page=5). Two release lines patched the same day [direct] |
| `typeorm` | `1.1.4`; `dev` = `1.1.4-nightly.20261230` | 1.1.4: 2026-12-03; 1.0.0: 2026-05-19 | [direct] [dist-tags](https://registry.npmjs.org/-/package/typeorm/dist-tags), [releases](https://api.github.com/repos/typeorm/typeorm/releases?per_page=5), [1.0.0](https://api.github.com/repos/typeorm/typeorm/releases/tags/1.0.0) |
| `@nestjs/typeorm` | `12.0.4` | 2026-12-22 | [direct] [registry](https://registry.npmjs.org/@nestjs/typeorm) |
| `@mikro-orm/core` | `7.2.17`; `latest-v6` = `6.6.22` | 2026-12-29 | [direct] [dist-tags](https://registry.npmjs.org/-/package/@mikro-orm/core/dist-tags), [releases](https://api.github.com/repos/mikro-orm/mikro-orm/releases?per_page=5) |
| `@mikro-orm/nestjs` | `7.1.0` | 2026-08-31 | [direct] [registry](https://registry.npmjs.org/@mikro-orm/nestjs) |
| `sequelize` | `6.37.8`; v7 = `@sequelize/core` `7.0.0-alpha.48` | 6.37.8: 2026-03-07; alpha.48: 2026-02-04 | [direct] [dist-tags](https://registry.npmjs.org/-/package/sequelize/dist-tags), [@sequelize/core tags](https://registry.npmjs.org/-/package/@sequelize/core/dist-tags), [releases](https://api.github.com/repos/sequelize/sequelize/releases?per_page=6) |
| `pg` (node-postgres) | `8.23.1` | 2026-09-30 | [direct] [registry](https://registry.npmjs.org/pg), [dist-tags](https://registry.npmjs.org/-/package/pg/dist-tags). No GitHub releases are used [direct] [releases API: empty](https://api.github.com/repos/brianc/node-postgres/releases?per_page=5) |
| `postgres` (postgres.js) | `4.4.0`; `v3-latest` = `3.4.12` | 2026-12-26; v4.0.0: 2026-10-29 | [direct] [dist-tags](https://registry.npmjs.org/-/package/postgres/dist-tags), [releases](https://api.github.com/repos/porsager/postgres/releases?per_page=12) |
| `prisma` | **`8.0.1`**; `prev` = `7.10.1` | 8.0.1: 2026-12-22 | [direct] [dist-tags](https://registry.npmjs.org/-/package/prisma/dist-tags), [v8.0.1 notes](https://api.github.com/repos/prisma/prisma/releases/tags/v8.0.1) |
| ZenStack (`@zenstackhq/orm`) | `3.10.5` | 2026-12-09 | [direct] [dist-tags](https://registry.npmjs.org/-/package/@zenstackhq/orm/dist-tags), [releases](https://api.github.com/repos/zenstackhq/zenstack/releases?per_page=3) |
| `orchid-orm` | `1.79.3` | last commit 2026-12-30 | [direct] [dist-tags](https://registry.npmjs.org/-/package/orchid-orm/dist-tags), [commits](https://api.github.com/repos/romeerez/orchid-orm/commits?per_page=2) |
| `slonik` | `49.18.0` | 2026-12-25 | [direct] [dist-tags](https://registry.npmjs.org/-/package/slonik/dist-tags), [releases](https://api.github.com/repos/gajus/slonik/releases?per_page=3) |

**Dropped from the comparison:**
- **Sequelize.** v6 last shipped in March 2026, and v7 has been alpha since at least March 2025 (alpha.46 is dated 2025-03-22) [direct] [releases](https://api.github.com/repos/sequelize/sequelize/releases?per_page=6). Starting a new project on either line is a poor bet [interp].
- **ZenStack v3.** It is a Prisma-API layer "built from scratch ("scratch" = Kysely)" with a "Prisma-superset" schema language and built-in access control [direct] [ZenStack docs](https://zenstack.dev/docs/). Its selling point, access control, is not needed on a server-authoritative game api [inference].
- **Orchid ORM and Slonik.** Both are active [direct, table], but neither has a first-party Nest integration [direct] (`api/AGENTS.md` list). Their niche overlaps Drizzle and Kysely, so I did not evaluate them further [interp].
- **MikroORM.** It is active and capable (§2), but it is a Unit-of-Work/identity-map ORM with its own Nest package. For "write one jsonb blob plus one log row per move", that model adds concepts without benefit [inference].

## 2. Candidate details

### Drizzle ORM (v1 RC)
- **Type safety: schema-in-TypeScript inference, no codegen.**
  - "There are no entity classes, decorators, or code generation steps." [direct] [Nest: Drizzle](https://docs.nestjs.com/data/drizzle.md)
  - "`$inferSelect` and `$inferInsert` helpers derive the row types from the table definition." [direct] (same page)
- **Nest integration is first-party.**
  - Install with `npm install --save @nestjs/drizzle drizzle-orm@rc pg`, plus `drizzle-kit@rc @types/pg`. Register with `DrizzleModule.forRoot({ drizzle, connection })` or `forRootAsync`, and inject with `@InjectDrizzle()`. There is no `forFeature()`. The client is closed on `app.close()` and on shutdown hooks. [direct] [Nest: Drizzle](https://docs.nestjs.com/data/drizzle.md)
  - "`@nestjs/drizzle` also supports Drizzle v0.35 and later", and the chapter targets v1 under the `rc` tag. [direct] (same page)
  - Peer dependencies: `drizzle-orm >=0.35.0 || >=1.0.0-0` and `@nestjs/* ^11 || ^12`. No runtime dependencies. [direct] [registry](https://registry.npmjs.org/@nestjs/drizzle)
- **Migrations.**
  - `drizzle-kit generate` "creates SQL migration files from your schema changes", and `drizzle-kit migrate` applies them. They can also run at startup via `migrate()` from `drizzle-orm/node-postgres/migrator` inside `forRootAsync`. With several instances starting at once, run `drizzle-kit migrate` as a release step. [direct] [Nest: Drizzle](https://docs.nestjs.com/data/drizzle.md)
  - v1 layout: "Each migration gets its own folder" (`drizzle/<ts>_<name>/migration.sql` + `snapshot.json`), and the shared journal was removed "to avoid Git conflicts". [direct] [upgrade-v1](https://orm.drizzle.team/docs/upgrade-v1)
  - Drift detection is limited. `check` "validates the local history and detects non-commutative migrations across branches… It does not verify the applied history in your database." [direct] (same page)
  - Other commands are `push`, `pull` (introspect), `export` and `studio`. [direct] [kit overview](https://orm.drizzle.team/docs/kit-overview)
- **ESM / TypeScript 6.**
  - Both packages "are published as ES modules only" and need Node `^20.19.0 || >=22.12.0`. [direct] [upgrade-v1](https://orm.drizzle.team/docs/upgrade-v1), [manifest](https://registry.npmjs.org/drizzle-orm/1.0.0-rc.6) (`"type":"module"`)
  - No TypeScript minimum or TS 6 statement found. [unverified] The repo's own skill says its recipes "run on Nest 12.5.1, with `@nestjs/drizzle` 0.0.2, `drizzle-orm` and `drizzle-kit` 1.0.0-rc" [direct] (`api/.agents/skills/nestjs-data/references/data.md`). Nest CLI 12 builds with TS ~6.0.2 (root `AGENTS.md`), so those recipes most likely compiled under TS 6 [inference].
- **jsonb typing.** `jsonb().$type<{ foo: string }>()`: "it **won't** check runtime values. It provides compile time protection for default values, insert and select schemas." [direct] [pg column types](https://orm.drizzle.team/docs/column-types/pg) So `jsonb().$type<z.infer<typeof matchStateSchema>>()` works as a pure type [inference].
- **Zod.**
  - Built in since v1: `drizzle-zod -> drizzle-orm/zod`, and "all new update will be added to Drizzle ORM directly". [direct] [v0→v1 changes](https://orm.drizzle.team/docs/v0-v1-changes)
  - Provides `createSelectSchema`, `createInsertSchema` and `createUpdateSchema`. A plain `jsonb()` maps to a generic JSON union. "providing a Zod schema will overwrite" a field, for example `preferences: z.object({ theme: z.string() })`. [direct] [Drizzle: zod](https://orm.drizzle.team/docs/zod)
  - Peer `zod: ^3.25.0 || ^4.0.0`, optional. [direct] [manifest](https://registry.npmjs.org/drizzle-orm/1.0.0-rc.6) `shared/` uses `zod ^4.6.7` [direct] (`shared/package.json`).
- **Transactions and locks.**
  - `db.transaction(async (tx) => …)`, `tx.rollback()`, nested `tx.transaction` as savepoints, and `{ isolationLevel, accessMode, deferrable }`. [direct] [transactions](https://orm.drizzle.team/docs/transactions)
  - Select builder: `for(strength: LockStrength, config: LockConfig = {})`, where `LockStrength = 'update' | 'no key update' | 'share' | 'key share'` and `LockConfig` takes `of`, plus either `noWait` or `skipLocked`. [direct] [select.ts](https://raw.githubusercontent.com/drizzle-team/drizzle-orm/main/drizzle-orm/src/pg-core/query-builders/select.ts), [select.types.ts](https://raw.githubusercontent.com/drizzle-team/drizzle-orm/main/drizzle-orm/src/pg-core/query-builders/select.types.ts). This was read on `main`; that the same code is in rc.6 is [unverified].
  - No built-in version column. Optimistic concurrency is `update(...).where(and(eq(id), eq(version, v))).returning()` with "treat no row as" a conflict, the pattern the repo skill uses for owner-scoped updates [direct] (`nestjs-data/SKILL.md`). Applying it to versions is [inference].
  - Caveat: repository methods that use the injected db "aren't part of" a transaction started elsewhere. Pass `tx`, or use `nestjs-cls`. [direct] [Nest: Drizzle](https://docs.nestjs.com/data/drizzle.md)
- **Raw SQL.** The `sql` template maps `${id}` to `$1` and "prevents any potential SQL Injection". `db.execute(sql…)` runs it, and `sql.raw()` is not escaped. [direct] [sql](https://orm.drizzle.team/docs/sql)
- **Weight and driver.**
  - No `dependencies`; `pg`, `postgres` and `zod` are optional peers; unpacked 4.98 MB, covering every dialect. [direct] [manifest](https://registry.npmjs.org/drizzle-orm/1.0.0-rc.6)
  - Nest's chapter uses `node-postgres`. [direct] [Nest: Drizzle](https://docs.nestjs.com/data/drizzle.md) The `postgres` peer range is `>=3`; compatibility with the postgres.js v4 rewrite is [unverified].

### Kysely
- **Type safety.** You hand Kysely a `Database` interface, written by hand or generated. Every listed generator (`kysely-codegen`, `kanel-kysely`, `prisma-kysely`, `kysely-typegen`, …) is "third-party". [direct] [generating types](https://kysely.dev/docs/generating-types)
- **Migrations are hand-written.**
  - Hand-written `up`/`down` with `Kysely<any>`, run by `Migrator` + `FileMigrationProvider`, with "a lock on the database level". [direct] [migrations](https://kysely.dev/docs/migrations)
  - No generation from a schema is described [direct, same page: all examples are hand-written]. The CLI `kysely-ctl` "is not part of the core". [direct] (same page)
- **ESM / TypeScript.** 0.29 is ESM-only, with "Minimum TypeScript version is now 5.4" and migration exports moved to `kysely/migration`. [direct] [v0.29.0](https://api.github.com/repos/kysely-org/kysely/releases/tags/v0.29.0) The manifest requires `node >=22.0.0`. [direct] [manifest](https://registry.npmjs.org/kysely/0.29.10)
- **Nest integration.** None first-party: not in Nest's list [direct] (`api/AGENTS.md`).
- **jsonb.** `JSONColumnType<SelectType, InsertType = string, UpdateType = string>`, "inserted/updated as stringified JSON strings" by default. [direct] [column-type.ts](https://raw.githubusercontent.com/kysely-org/kysely/master/src/util/column-type.ts) Using a Zod-inferred `SelectType` is plain TypeScript [inference]. There is no Zod integration [direct] (zod absent from the [manifest](https://registry.npmjs.org/kysely/0.29.10)).
- **Transactions and locks.**
  - `db.transaction().execute(async (trx) => …)`: an exception rolls back and rethrows. [direct] [transaction example](https://kysely.dev/docs/examples/transactions/simple-transaction)
  - `forUpdate()`, `forShare()`, `forNoKeyUpdate()`, `forKeyShare()`, `skipLocked()` and `noWait()` are all available. [direct] [select-query-builder.ts](https://raw.githubusercontent.com/kysely-org/kysely/master/src/query-builder/select-query-builder.ts)
- **Weight.** No dependencies; unpacked 1.78 MB. [direct] [manifest](https://registry.npmjs.org/kysely/0.29.10)

### TypeORM 1.x
- **Type safety.** Decorated entity classes. The `api` tsconfig already has `experimentalDecorators` and `emitDecoratorMetadata` [direct] (`api/tsconfig.json`).
- **Nest integration is first-party.** `TypeOrmModule.forRoot(...)`. "Don't use `synchronize: true` in production". [direct] [Nest: TypeORM](https://docs.nestjs.com/data/typeorm.md) Peer `typeorm ^0.3.0 || ^1.0.0-dev`. [direct] [registry](https://registry.npmjs.org/@nestjs/typeorm)
- **Migrations.** `migration:generate` compares entities "with existing database schema on the server". [direct] [generating](https://typeorm.io/docs/migrations/generating)
- **ESM / Node.** Dual package (`exports` `"."` → `import: ./index.mjs`, `require: ./index.js`), node `^20.19.0 || ^22.13.0 || >=24.11.0`. [direct] [manifest](https://registry.npmjs.org/typeorm/1.1.4) The 1.0 notes say "Node.js 20+ required". [direct] [release notes](https://typeorm.io/docs/releases/1.0/release-notes)
- **jsonb.** Supported (`json`, `jsonb`, `jsonpath`), using the `pg` driver. [direct] [postgres driver](https://typeorm.io/docs/drivers/postgres) The TypeScript type is the property annotation [inference]. No runtime check is documented [unverified].
- **Locks and optimistic concurrency.**
  - `setLock('pessimistic_write')` → `FOR UPDATE`, plus `for_no_key_update`, `for_key_share`, `setOnLocked('nowait' | 'skip_locked')`, and `setLock('optimistic', version)` with `@Version`. [direct] [select query builder](https://typeorm.io/docs/query-builder/select-query-builder)
  - `@VersionColumn` increments "each time you call `save`". [direct] [entities](https://typeorm.io/docs/entity/entities)
  - The repo skill warns that `save()` "inserts the row if it's gone". [direct] (`nestjs-data/SKILL.md`)
- **Weight.** 10 runtime dependencies (`ansis`, `dayjs`, `debug`, `tslib`, `yargs`, `dedent`, `tinyglobby`, `sql-highlight`, `reflect-metadata`, `@sqltools/formatter`); unpacked 21.8 MB. [direct] [manifest](https://registry.npmjs.org/typeorm/1.1.4)
- **Zod.** None found [unverified].

### MikroORM 7
- **Platform requirements.**
  - "native ESM package", "Node 22.17+", "TypeScript 5.8+", and `moduleResolution` must be `node20`, `nodenext` or `bundler`. [direct] [v6→v7](https://mikro-orm.io/docs/upgrading-v6-to-v7) The api uses `module: NodeNext` [direct] (`api/tsconfig.json`).
  - "`knex` replaced with `kysely` as query runner". The query runner uses `pg.Pool`. [direct] (same page)
- **Entity definitions.** Decorators moved to `@mikro-orm/decorators` in legacy and ES variants; `defineEntity` is an alternative. [direct] (same page)
- **Locks and optimistic concurrency.**
  - "an open transaction is required" for pessimistic locks; `LockMode.PESSIMISTIC_WRITE` → `for update`.
  - Optimistic locking with `@Property({ version: true })` throws `OptimisticLockError`.

  [direct] [transactions](https://mikro-orm.io/docs/transactions)
- **JSON.** `type: 'json'`, typed by the property annotation. [direct] [JSON properties](https://mikro-orm.io/docs/json-properties)
- **Nest integration.** Via `@mikro-orm/nestjs` 7.1.0, peer `@nestjs/* ^11 || ^12`. [direct] [registry](https://registry.npmjs.org/@mikro-orm/nestjs) This is not a `@nestjs/*` package [direct] (`api/AGENTS.md` list).
- **Weight.** Core has no `dependencies`; unpacked 1.78 MB. [direct] [manifest](https://registry.npmjs.org/@mikro-orm/core/7.2.17)

### Raw drivers (`pg`, `postgres`)
- `pg` 8.23.1 is the driver behind Drizzle's Nest chapter, TypeORM, MikroORM and Prisma 7's adapter (`@prisma/adapter-pg` depends on `pg ^8.16.3`). [direct] [Nest: Drizzle](https://docs.nestjs.com/data/drizzle.md), [TypeORM postgres](https://typeorm.io/docs/drivers/postgres), [v6→v7](https://mikro-orm.io/docs/upgrading-v6-to-v7), [adapter-pg manifest](https://registry.npmjs.org/@prisma/adapter-pg/7.10.1)
- postgres.js v4 "rewrites everything below the public API". It is ESM-only, and "The server decides the type of every parameter (`infer: false` by default)". [direct] [v4.0.0](https://api.github.com/repos/porsager/postgres/releases?per_page=12)
- Raw drivers leave migrations, row types and jsonb typing to you. Drizzle on top of `pg` adds those at the cost of one dependency-free package [inference].

## 3. Prisma 7: what it changed, and what it still costs here

**What Prisma 7 changed (to be fair):**
- The Rust-free `prisma-client` brings "faster queries, smaller bundle size, and require less system resources" (no numbers given). [direct] [Upgrade to Prisma 7](https://www.prisma.io/docs/orm/v7/more/upgrade-guides/upgrading-versions/upgrading-to-prisma-7)
- "Prisma ORM v7 uses `node-pg` instead of the Rust-based query engine." [direct] (same page)
- It "ships as an ES module". [direct] (same page)
- `prisma.config.ts` is the default place for CLI configuration. [direct] (same page)
- It has a documented optimistic-concurrency pattern (a `version` field + `updateMany` with `where: { id, version }`). [direct] [v7 transactions](https://www.prisma.io/docs/orm/v7/prisma-client/queries/transactions)

**What it still costs in this repo:**
- **A codegen step is part of the build.**
  - "`output` field is now **required**". "`migrate dev` and `db push` no longer run `prisma generate` automatically." [direct] [Upgrade to Prisma 7](https://www.prisma.io/docs/orm/v7/more/upgrade-guides/upgrading-versions/upgrading-to-prisma-7)
  - In this repo, that cost shows up as `"build": "prisma generate && nest build"`, `"start:dev": "prisma generate && …"`, `/api/src/generated` in `.gitignore`, and `allowBuilds` entries for `@prisma/engines` and `prisma` [direct] (`api/package.json`, `.gitignore`, `pnpm-workspace.yaml`).
- **A driver adapter is required.** "require a driver adapter for all databases"; its pool settings "may differ significantly from Prisma ORM v6 defaults". [direct] (same page)
- **Package weight.**
  - `@prisma/client` 7.10.1 is a production dependency: unpacked 74.5 MB, depending on `@prisma/client-runtime-utils`.
  - The `prisma` CLI depends on `mysql2`, `postgres`, `@prisma/dev`, `@prisma/engines` and `@prisma/studio-core`, and is 42.0 MB unpacked.

  [direct] [client manifest](https://registry.npmjs.org/@prisma/client/7.10.1), [CLI manifest](https://registry.npmjs.org/prisma/7.10.1). Unpacked size is not runtime cost, and how much of the client loads at runtime is [unverified].
- **jsonb is untyped.** "Prisma's `Json` fields are untyped by default. To add strong typing, you can use the external package prisma-json-types-generator." That means one more generator plus a `declare global namespace PrismaJson`. [direct] [v7 Json fields](https://www.prisma.io/docs/orm/v7/prisma-client/special-fields-and-types/working-with-json-fields)
- **There is no `FOR UPDATE` in the client.**
  - The v7 transactions page never documents row locks. It points to `$executeRaw` "for features that Prisma Client does not yet support". Interactive transactions default to `maxWait` 2000 ms and `timeout` 5000 ms. [direct] [v7 transactions](https://www.prisma.io/docs/orm/v7/prisma-client/queries/transactions)
  - The long-standing requests (#17136, 71 reactions; #5983) were closed on 2026-12-23 with "Prisma ORM 8.0.1 can lock the rows it reads with `FOR UPDATE`". For Prisma 7 users, the closing comment only points to the upgrade. [direct] [#17136](https://api.github.com/repos/prisma/orm/issues/17136), [closing comment](https://github.com/prisma/orm/issues/17136#issuecomment-7994908385), [#5983](https://api.github.com/repos/prisma/orm/issues/5983)
  - So on 7, locking a match row needs `$queryRaw` inside `$transaction` [interp].
- **7 is now the previous major.** "Prisma 7 receives fixes for 18 months after this release" (8.0.1, 2026-12-22), which runs to about June 2028 [direct for the quote; the end date is my inference]. [v8.0.1 notes](https://api.github.com/repos/prisma/prisma/releases/tags/v8.0.1) For PostgreSQL the upgrade is "keep your `schema.prisma` and rewrite every query in one pass", or run 7 and 8 side by side and move route by route. [direct] [upgrade guides](https://www.prisma.io/docs/guides/upgrade-prisma-orm)

**Prisma 8 as an alternative in its own right:**
- **A new API.** `prisma.board.findUnique({ where })` → `db.orm.public.Board.where({ slug }).first()`. [direct] [7→8 PostgreSQL](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql)
- **Still a generation step.** "has no `generate` command"; you run `prisma contract emit` and commit `contract.json`/`contract.d.ts` after every change. [direct] (same page), [contract artifact](https://www.prisma.io/docs/orm/contract-authoring/the-contract-artifact)
- **Migrations and driver.** "does not read the `prisma/migrations` folder". `pg` 8.22+ is the driver. [direct] [7→8 PostgreSQL](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql)
- **Typed JSON uses ArkType, not Zod.** It comes through an `arktype-json` extension, and values are checked on read, "not when it writes it". [direct] [arktype-json](https://www.prisma.io/docs/orm/extensions/arktype-json)
- **Versions.** Node 22.18+ / 24.11+ / 26+, TypeScript "5.9 or newer"; TS 6 is not named. [direct] [supported versions](https://www.prisma.io/docs/orm/supported-versions)
- **Maturity.** GA only for PostgreSQL. The release lists known issues, such as "`create()` can compile without a required foreign key". [direct] [v8.0.1 notes](https://api.github.com/repos/prisma/prisma/releases/tags/v8.0.1) It is 8 days old, and `api/AGENTS.md` deliberately pins Prisma 7 [direct]. Whether Nest documents a Prisma 8 integration is [unverified].

## 4. Comparison

| | Drizzle v1 rc | Kysely 0.29 | TypeORM 1.1 | MikroORM 7 | Prisma 7 (current) | Prisma 8 |
|---|---|---|---|---|---|---|
| Types from | TS table defs, inferred | Hand-written/3rd-party generated interface | Decorated classes | Decorators or `defineEntity` | `prisma generate` | `contract emit` |
| Build-time codegen | none | none (optional introspection) | none | none | yes | yes (commit output) |
| Migrations | generated SQL, per-folder | hand-written TS | generated from entity↔DB diff | `@mikro-orm/migrations` [unverified detail] | Prisma Migrate | new `migration plan` / `db migrate` |
| ESM | ESM-only | ESM-only | dual | ESM | ESM | ESM [interp] |
| Nest | **first-party** `@nestjs/drizzle` 0.0.2 | none | **first-party** `@nestjs/typeorm` 12.0.4 | `@mikro-orm/nestjs` documented, no package: own `PrismaService` ([Nest: Prisma](https://docs.nestjs.com/data/prisma.md)) | [unverified] |
| jsonb ↔ Zod type | `.$type<z.infer<…>>()` + Zod override in `drizzle-orm/zod` | `JSONColumnType<z.infer<…>>` | property type | property type | 3rd-party generator | ArkType only (documented) |
| `FOR UPDATE` | `.for('update', {skipLocked\|noWait})` | `.forUpdate().skipLocked()` | `setLock('pessimistic_write')` | `LockMode.PESSIMISTIC_WRITE` | raw SQL only | yes |
| Optimistic | manual `WHERE version` | manual | `@VersionColumn` / `setLock('optimistic')` | `version: true` | manual `updateMany` (documented) | [unverified] |
| Runtime deps | 0 (+`pg`) | 0 (+`pg`) | 10 (+`pg`) | 0 in core (+driver pkgs) | client-runtime-utils + adapter-pg + `pg` | 5 `@prisma/orm-*` + `pg` |
| Stability | **RC** | 0.x stable lines | 1.x stable | 7.x stable | stable, maintenance until ~2028-06 | GA 8 days |

Sources: §1–§3 above.

## 5. Recommendation for this project

**Decision criteria, in order:**
1. Correct concurrent writes: row locks and transactions, with no raw-SQL detour. [inference: required by the per-move write pattern in `service-split.md`]
2. A jsonb column typed from the Zod schemas in `shared/`.
3. Nest support: a first-party package (Drizzle, TypeORM) beats a docs-only recipe (Prisma), though the gap is small.
4. No build-time codegen step, and plain SQL migrations to review.
5. ESM and TS 6 fit.
6. Maintenance outlook.
7. Footprint.

**Pick Drizzle v1 (`drizzle-orm@1.0.0-rc.6` + `drizzle-kit@1.0.0-rc.6`, exact pins) on `pg`, through `@nestjs/drizzle`.**

It meets 1–5 directly (§2). It takes the v1 docs path that both Nest and Drizzle now document [direct] [Nest: Drizzle](https://docs.nestjs.com/data/drizzle.md). Starting on 0.45 would mean a later 0.x → v1 conversion of relations and migration folders (`drizzle-kit up`) [direct] [upgrade-v1](https://orm.drizzle.team/docs/upgrade-v1).

Suggested shape [inference]:
- `matches(id, game_id, state jsonb $type<MatchState>, version int, …)`, `match_actions(match_id, seq, …)` with `unique(match_id, seq)`, `rooms`, `room_players`.
- Each move runs in `db.transaction`: `select … .for('update')` on the match row, apply the rules, `update` the state and `version`, `insert` the action. Alternatively, skip the lock and use a single `update … where version = $expected returning`.
- Validate client payloads with Zod at the gateway, as `StandardSchemaValidationPipe` already does.

**Choose differently if:**
- You won't accept an RC → Kysely 0.29 (stable, zero-dependency, row locks). You give up Nest first-party support and migration generation [direct, §2].
- The team wants Prisma's API long-term → go straight to Prisma 8 now (with zero models it's cheap). Accept that it is 8 days old, uses ArkType for typed JSON, and needs a `contract emit` step [direct, §3].
- **Not** TypeORM: `save()` upsert hazard, 10 dependencies, 21.8 MB. **Not** MikroORM: Unit of Work buys nothing here [interp].

**What a switch to Drizzle touches** (nothing edited by this research):
- `api/package.json`:
  - Remove `@prisma/adapter-pg`, `@prisma/client` and `prisma`.
  - Add `@nestjs/drizzle`, `drizzle-orm@1.0.0-rc.6` and `pg`; dev: `drizzle-kit@1.0.0-rc.6`, `@types/pg`.
  - `build` → `nest build`; `start:dev` → `nest start --watch`.
- Delete `api/prisma7.config.ts` and `api/prisma/` (schema only, no migrations yet). Add `api/drizzle.config.ts` (`dialect: 'postgresql'`, `schema`, `out: './drizzle'`, `dbCredentials.url`) and a schema file such as `api/src/db/schema.ts` [direct for the config shape: [Nest: Drizzle](https://docs.nestjs.com/data/drizzle.md)].
- `api/src/main.ts`:
  - Drop `import { PrismaClient } …` (line 1) and `import { PrismaPg } …` (line 14).
  - Drop the `PrismaService` class (lines 16–27) and its entry in `providers` (line 45). `OnModuleDestroy` (line 6) then becomes unused.
  - Add `DrizzleModule.forRootAsync({ inject: [ConfigService], useFactory: … })` to `imports`, keeping `DATABASE_URL` from `ConfigService`.
- `.gitignore`: drop `/api/src/generated`.
- `pnpm-workspace.yaml`: drop the `allowBuilds` entries for `"@prisma/engines"` and `prisma`. Whether Drizzle or `pg` needs any build scripts is [unverified], likely none.
- `api/AGENTS.md`: replace the whole "## Database: Prisma" section (Prisma 7 pin, `prisma generate`, `PrismaService`, `prisma migrate dev`) with Drizzle rules:
  - `drizzle-orm`/`drizzle-kit` pinned to the same rc;
  - `pnpm exec drizzle-kit generate --name <change>`, then review and commit `drizzle/…/migration.sql`;
  - inject with `@InjectDrizzle()`;
  - "Nothing applies migrations in the Docker image yet" stays true.
- Root `AGENTS.md`: no change needed. The `DATABASE_URL`/`api/.env` lines still hold, because drizzle-kit "loads the `.env` file from the directory you run it in" [direct] [Nest: Drizzle](https://docs.nestjs.com/data/drizzle.md).
- `compose.yaml`: no change (same `DATABASE_URL`, same `db`).
- `api/Dockerfile`: no change for build. It runs the package `build` script, which no longer calls `prisma generate`. If you later migrate at startup, the `drizzle/` folder must reach `/prod/api`; whether `pnpm deploy --legacy` copies it without a `files` field is [unverified].
- `api/.agents/skills/nestjs-data/`: already Drizzle-first. Its rule "If the project already uses one, keep it" targets mixing ORMs. With zero models it doesn't argue for keeping Prisma [interp].

## Contradictions

- **"Latest" Drizzle.** npm `latest` is `0.45.4`, but Nest's chapter and Drizzle's docs target `drizzle-orm@rc` (v1) [direct] ([dist-tags](https://registry.npmjs.org/-/package/drizzle-orm/dist-tags) vs [Nest: Drizzle](https://docs.nestjs.com/data/drizzle.md)). Both are "current". The docs are v1 only.
- **Prisma pin vs npm latest.** `api/AGENTS.md` says keep Prisma on 7 because "`latest` on npm is Prisma 8, a different CLI". Prisma's own notes put 7 on an 18-month fix window and describe the move to 8 as a query rewrite [direct] ([v8.0.1 notes](https://api.github.com/repos/prisma/prisma/releases/tags/v8.0.1), [upgrade guides](https://www.prisma.io/docs/guides/upgrade-prisma-orm)). The pin made sense, but it defers rather than avoids that cost [interp].
- **Typed JSON validation differs.** Drizzle `$type` never checks at runtime. Prisma 8 `arktype-json` checks on read but not on write [direct] ([Drizzle pg types](https://orm.drizzle.team/docs/column-types/pg), [arktype-json](https://www.prisma.io/docs/orm/extensions/arktype-json)). Neither replaces Zod validation at the gateway [inference].

## Missing evidence

- TypeScript 6 support is not stated by Drizzle, TypeORM or Kysely. Kysely, MikroORM and Prisma 8 give only minimums (5.4, 5.8, 5.9). Compile-testing `drizzle-orm@1.0.0-rc.6` under `typescript ~6.0.2` is the cheap check. [unverified]
- I don't know whether rc.6 contains the same `for()`/`LockConfig` as `main`. [unverified]
- Drizzle v1 has no stable release date [direct: none given]. I don't know whether the 1.0 final will need migration-folder or API changes from rc.6. [unverified]
- I did not find how Prisma 8 does optimistic concurrency, or whether Nest documents Prisma 8. [unverified]
- Runtime memory and cold-start comparisons: none from primary sources. Only unpacked sizes are given here.
- Drizzle's compatibility with postgres.js v4 is [unverified]; the recommendation uses `pg`.

## Sources

**Kept**
- NestJS: [Drizzle](https://docs.nestjs.com/data/drizzle.md), [TypeORM](https://docs.nestjs.com/data/typeorm.md), [Prisma](https://docs.nestjs.com/data/prisma.md). Integration facts.
- Repo: `api/.agents/skills/nestjs-data/SKILL.md`, `references/data.md`, `api/AGENTS.md`, `api/package.json`, `api/src/main.ts`, `api/tsconfig.json`, `pnpm-workspace.yaml`, `.gitignore`, `compose.yaml`, `api/Dockerfile`, `shared/package.json`. Current state and the touch list.
- Drizzle: [upgrade-v1](https://orm.drizzle.team/docs/upgrade-v1), [v0→v1 changes](https://orm.drizzle.team/docs/v0-v1-changes), [pg column types](https://orm.drizzle.team/docs/column-types/pg), [zod](https://orm.drizzle.team/docs/zod), [transactions](https://orm.drizzle.team/docs/transactions), [sql](https://orm.drizzle.team/docs/sql), [kit overview](https://orm.drizzle.team/docs/kit-overview), source [select.ts](https://raw.githubusercontent.com/drizzle-team/drizzle-orm/main/drizzle-orm/src/pg-core/query-builders/select.ts) / [select.types.ts](https://raw.githubusercontent.com/drizzle-team/drizzle-orm/main/drizzle-orm/src/pg-core/query-builders/select.types.ts).
- Kysely: [v0.29.0 release](https://api.github.com/repos/kysely-org/kysely/releases/tags/v0.29.0), [migrations](https://kysely.dev/docs/migrations), [generating types](https://kysely.dev/docs/generating-types), [transactions](https://kysely.dev/docs/examples/transactions/simple-transaction), source [select-query-builder.ts](https://raw.githubusercontent.com/kysely-org/kysely/master/src/query-builder/select-query-builder.ts) / [column-type.ts](https://raw.githubusercontent.com/kysely-org/kysely/master/src/util/column-type.ts).
- TypeORM: [1.0.0 release](https://api.github.com/repos/typeorm/typeorm/releases/tags/1.0.0), [1.0 release notes](https://typeorm.io/docs/releases/1.0/release-notes), [select query builder](https://typeorm.io/docs/query-builder/select-query-builder), [migration generate](https://typeorm.io/docs/migrations/generating), [postgres driver](https://typeorm.io/docs/drivers/postgres), [entities](https://typeorm.io/docs/entity/entities).
- MikroORM: [v6→v7](https://mikro-orm.io/docs/upgrading-v6-to-v7), [transactions](https://mikro-orm.io/docs/transactions), [JSON properties](https://mikro-orm.io/docs/json-properties).
- Prisma: v7 [upgrade guide](https://www.prisma.io/docs/orm/v7/more/upgrade-guides/upgrading-versions/upgrading-to-prisma-7), [transactions](https://www.prisma.io/docs/orm/v7/prisma-client/queries/transactions), [Json fields](https://www.prisma.io/docs/orm/v7/prisma-client/special-fields-and-types/working-with-json-fields); v8 [release notes](https://api.github.com/repos/prisma/prisma/releases/tags/v8.0.1), [upgrade guides](https://www.prisma.io/docs/guides/upgrade-prisma-orm), [7→8 PostgreSQL](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql), [contract artifact](https://www.prisma.io/docs/orm/contract-authoring/the-contract-artifact), [arktype-json](https://www.prisma.io/docs/orm/extensions/arktype-json), [supported versions](https://www.prisma.io/docs/orm/supported-versions); issues [#17136](https://github.com/prisma/orm/issues/17136), [#5983](https://github.com/prisma/orm/issues/5983).
- npm registry dist-tags, manifests and `time` fields, and GitHub releases APIs, as linked in §1.

**Rejected or deprioritized**
- Web search snippets and blog comparisons: used only to find URLs, never as evidence.
- `https://orm.drizzle.team/docs/select`: the extracted text stopped before any locking section, so I used the source code instead.
- The Prisma v8 `/docs/orm/prisma-client/queries/transactions` page, which now redirects to v8: used only for the v8 transaction facts. v7 facts come from `/docs/orm/v7/…`.
- The full registry documents for `drizzle-orm`, `typeorm`, `@mikro-orm/core` and `orchid-orm` (over 5 MB): I used the dist-tags endpoints, version manifests and GitHub releases instead.
- ZenStack, Orchid ORM, Slonik and Sequelize: checked for maintenance only, then dropped (§1).

## Method note

Most pages were read through the fetch tool's "answer" extraction, which quotes through a summarizer. The NestJS Drizzle and TypeORM chapters and the dist-tags endpoints were read raw. Quotes are faithful to the extracted text, but not every one was character-checked against the raw page. I compiled and ran no code; every compatibility claim marked [unverified] still needs a local `pnpm build` check.
