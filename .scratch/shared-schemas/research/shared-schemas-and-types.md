As of 2026-12-29

# Research: Should `web/` and `api/` share a Zod schemas and types library?

## Question

Should this repo create a shared schemas and types library, using Zod, that both `web/` (Next.js 16.5.3, TypeScript 7) and `api/` (NestJS 12, TypeScript 6, socket.io gateway) consume? What are the alternatives, and what is the best way to share schemas and types in this repo's layout?

Evidence labels: **[direct]** means the source says or shows it. **[interp]** means my reading of the source. **[inference]** means my own reasoning. **[unverified]** means I could not confirm it from a primary source.

## Summary

Don't build a shared library yet, but do add server-side validation. The trust boundary is client→server socket payloads, and NestJS 12 validates them out of the box with `StandardSchemaValidationPipe` and `@MessageBody({ schema })`. That needs only `zod` in `api/`: no `nestjs-zod`, no class-validator, nothing on the web. A shared package starts to pay off once structured payloads cross the wire, which means the first real game action or view event. At that point the smallest robust setup is:

- a root pnpm workspace with a tiny `shared/` package;
- `shared/` compiled by `tsc` to `dist/`, exporting Zod schemas, the inferred types and the socket.io event maps;
- `web/` importing only types from it.

Every way of sharing code needs a wider Docker build context, because `shared/` sits outside both `./api` and `./web`.

## Repo facts checked

- [direct] The root has no `pnpm-workspace.yaml`. Each app has its own lockfile, and `api/pnpm-workspace.yaml` holds only `allowBuilds` (for `@prisma/engines` and `prisma`) and one `overrides` entry. `compose.yaml` builds with `context: ./web` and `build: ./api`. Both Dockerfiles `COPY package.json pnpm-lock.yaml` from their own context.
- [direct] `api/tsconfig.json`:
  - `"module": "nodenext"`
  - `"rootDir": "./src"`, `"outDir": "./dist"`
  - `"include": ["src"]`
  - `"experimentalDecorators": true`, `"emitDecoratorMetadata": true`
  - `"skipLibCheck": true`, `"strict": true`
- [direct] `web/tsconfig.json`:
  - `"moduleResolution": "bundler"`, `"noEmit": true`
  - `"skipLibCheck": true`, `"strict": true`
  - `paths: {"@/*": ["./*"]}`
  - no decorator flags
- [direct] `web/next.config.ts` sets `output: "standalone"` and has `turbopack.rules` only, with no `root`.
- [direct] The api has one handler, `@SubscribeMessage("hello") hello(@MessageBody() name?: string): string`. The web calls `socket.emit("hello", "Next.js", setMessage)` with `transports: ["websocket"]`.
- [direct] `api/prisma/schema.prisma` has no models yet. The generated `api/src/generated/prisma/` is gitignored and built by `prisma generate`.

---

## Findings

### A. Validation at the trust boundary (NestJS 12)

1. **Claim:** NestJS 12 ships `StandardSchemaValidationPipe` in `@nestjs/common`. It accepts any Standard Schema library (Zod, Valibot, ArkType), and `@MessageBody()` takes a `{ schema }` option. Nest's own docs describe this as "the single source of truth for a payload… no class or reflection metadata is involved".
   - The installed `@nestjs/common@12.7.6` exports `pipes/standard-schema-validation.pipe.js` and depends on `@standard-schema/spec` `1.1.0`.
   - The installed `@nestjs/websockets` declares `MessageBody(options: ParameterDecoratorOptions)` and `MessageBody(propertyKey: string, options: ParameterDecoratorOptions)`, with the doc example `@MessageBody({ schema: z.object({ data: z.string() }) })`.

   **Sources:** [Nest: Validation](https://docs.nestjs.com/application/validation.md), [Nest: WebSocket pipes](https://docs.nestjs.com/websockets/pipes.md), `api/node_modules/@nestjs/common/pipes/index.js`, `api/node_modules/@nestjs/websockets/decorators/message-body.decorator.d.ts`. **Support:** direct. **Confidence:** high.

2. **Claim:** By default the pipe throws an HTTP exception. "Only a `WsException` reaches the client with its own message. Any other exception, including the `BadRequestException` that the built-in validation pipes throw by default, is reported to the client as `'Internal server error'`." The fix is `exceptionFactory: (issues) => new WsException(...)`.
   **Sources:** [Nest: WebSocket pipes](https://docs.nestjs.com/websockets/pipes.md), [Nest: Validation § WebSockets and Microservices](https://docs.nestjs.com/application/validation.md). **Support:** direct. **Confidence:** high.

3. **Claim:** Validation and handler errors never reach the client's ack callback. `BaseWsExceptionFilter` emits a separate `exception` event (`this.emitMessage(client, 'exception', payload)`).
   - A **string** `WsException` becomes `{ status: 'error', message, cause: { pattern, data } }`.
   - An **object or array** (for example `new WsException(issues)`) is emitted as is, with no wrapper: `if (isObject(result)) return this.emitMessage(client, 'exception', result)`.
   - Global exception filters "don't apply to gateways". Bind them with `@UseFilters()`.

   **Sources:** `api/node_modules/@nestjs/websockets/exceptions/base-ws-exception-filter.js`, [Nest: WebSocket exception filters](https://docs.nestjs.com/websockets/exception-filters.md). **Support:** direct.
   Consequence [inference]: the web must listen for `exception`, or call `socket.timeout(ms).emitWithAck(...)` so that a rejected call fails instead of hanging. Today's `socket.emit("hello", "Next.js", setMessage)` would just never update on a validation error. **Confidence:** high.

4. **Claim:** The decorator does not infer the handler parameter type from the schema. Docs examples annotate it by hand: `@MessageBody({ schema: createEventSchema }) data: CreateEventDto` with `type CreateEventDto = z.infer<typeof createEventSchema>`.
   - By default the pipe passes the schema's **output** to the handler (`transform: true`).
   - Unknown keys follow the schema: `z.object()` strips them and `z.strictObject()` rejects them.

   **Sources:** [Nest: Validation](https://docs.nestjs.com/application/validation.md). **Support:** direct, plus [interp] that a mismatched annotation is not caught. **Confidence:** high.

5. **Claim:** `SubscribeMessage` is declared as `<T = string>(message: T) => MethodDecorator`. `@SubscribeMessage<keyof ClientToServerEvents>("hello")` can type-check the event **name**, but nothing checks the handler's signature against a socket.io event map.
   **Sources:** `api/node_modules/@nestjs/websockets/decorators/subscribe-message.decorator.d.ts`. **Support:** direct (signature) + inference (no signature check). **Confidence:** medium.

6. **Claim:** Nest-specific Zod or contract libraries are not needed and do not declare Nest 12 support:
   - `nestjs-zod@5.6.0` has peer `"@nestjs/common": "^10.0.0 || ^11.0.0"`.
   - `@ts-rest/nest@3.52.1` has peer `^9.0.0 || ^10.0.0 || ^11.0.0`.

   **Sources:** [npm registry nestjs-zod](https://registry.npmjs.org/nestjs-zod/latest), [npm registry @ts-rest/nest](https://registry.npmjs.org/@ts-rest/nest/latest). **Support:** direct. **Confidence:** high.

7. **Claim:** class-validator DTOs still work through `ValidationPipe`, but they are classes with decorators that need `class-validator` and `class-transformer` at runtime. Sharing them with the browser would ship those libraries and require decorator settings that `web/tsconfig.json` lacks. Nest's schema path avoids classes entirely, so it is the natural fit for code shared with Next.
   **Sources:** [Nest: Validation](https://docs.nestjs.com/application/validation.md), `web/tsconfig.json`. **Support:** interpretation. **Confidence:** medium.

### B. Zod 4 today

8. **Claim:** The current release is `zod@4.6.7` (npm `latest`). Its exports include `zod`, `zod/mini`, `zod/v4/core` and a new `zod/compile`, described as "AOT compilation: Ahead-of-time schema compilation for hot validation paths". Requirements: "tested against TypeScript v5.5 and later", and "You must enable `strict` mode". Both apps are strict.
   **Sources:** [npm registry zod](https://registry.npmjs.org/zod/latest), [zod.dev llms.txt](https://zod.dev/llms.txt), [zod.dev](https://zod.dev/). **Support:** direct. **Confidence:** high.

9. **Claim:** Zod Mini has the "exact same functionality" through a tree-shakable functional API.
   - Bundle sizes (gzip), Mini vs regular: 2.12 kB vs 5.91 kB for a simple schema, and 4.0 kB vs 13.1 kB with objects. All of regular Zod is about 17 kB.
   - The author advises: "you should probably use regular Zod unless you have uncommonly strict constraints around bundle size".
   - Mini does not load the English locale by default, so messages read "Invalid input".

   **Sources:** [Zod Mini](https://zod.dev/packages/mini). **Support:** direct. **Confidence:** high.

10. **Claim:** Zod implements Standard Schema in its core base type. `$ZodType` defines `get "~standard"()` lazily in `v4/core/schemas.ts`, and "All Zod Mini schemas extend … `z.core.$ZodType`", so both flavours work with Nest's pipe.
    **Sources:** [zod source v4/core/schemas.ts](https://raw.githubusercontent.com/colinhacks/zod/main/packages/zod/src/v4/core/schemas.ts), [Zod Mini](https://zod.dev/packages/mini), [Zod for library authors](https://zod.dev/library-authors). **Support:** direct for core, interpretation for Mini. **Confidence:** high.

11. **Claim:** Zod 4 converts to JSON Schema natively with `z.toJSONSchema()`. Some types are unrepresentable, for example `z.date()`, `z.bigint()` and `z.transform()`. `z.fromJSONSchema()` is "Experimental".
    **Sources:** [Zod: JSON Schema](https://zod.dev/json-schema). **Support:** direct. **Confidence:** high.
    [inference] This only matters if docs or codegen are ever needed. With no HTTP API there is no OpenAPI consumer.

12. **Claim:** The web does not need runtime validation of server→client messages. The server is first-party and authoritative. socket.io's own caution is about *input*: "These type hints do not replace proper validation/sanitization of the input. As usual, never trust user input."
    [inference] If the web uses only `import type` from the shared code, no Zod reaches the browser bundle, so Mini versus full Zod does not matter.
    **Sources:** [socket.io TypeScript](https://socket.io/docs/v4/typescript/). **Support:** direct (caution) + inference. **Confidence:** medium.

### C. Typed socket.io events

13. **Claim:** socket.io v4 has first-class generics.
    - Server: `new Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>()`.
    - Client: `Socket<ServerToClientEvents, ClientToServerEvents>`. The docs note "the types are reversed".
    - Acks are typed as callback parameters, and the result of `socket.timeout(5_000).emitWithAck(...)` is inferred.
    - Namespaces can have their own maps.

    **Sources:** [socket.io TypeScript](https://socket.io/docs/v4/typescript/). **Support:** direct. **Confidence:** high.

14. **Claim:** In a Nest gateway the event maps can only go on the injected objects, as plain annotations: `@WebSocketServer() server: Server<C2S, S2C>` and `@ConnectedSocket() client: Socket<C2S, S2C>`. The Nest docs show these untyped (`server: Server`).
    [inference] Combine runtime schemas and event maps by writing the maps in terms of the schemas. For example, `hello: (name: z.input<typeof helloSchema>, ack: (msg: string) => void) => void`:
    - Use `z.input` for what the client sends, because the client sends input-shaped data.
    - Use `z.output` / `z.infer` for what the handler receives after the pipe.

    **Sources:** [Nest: Gateways](https://docs.nestjs.com/websockets/gateways.md), [socket.io TypeScript](https://socket.io/docs/v4/typescript/). **Support:** interpretation + inference. **Confidence:** medium.

### D. Alternatives

15. **(a) Types-only shared file (no runtime schemas shared).** The cheapest to consume, because `import type` disappears at runtime. But the server still needs a schema, so the type would be written twice, or kept in step through `satisfies`/annotations.
    - A shared `.ts` file imported by the api's `tsc` hits the `rootDir` rule (finding 24).
    - Making it a hand-written `.d.ts` avoids the rule, but both apps set `skipLibCheck: true`, which means "Skip type checking of declaration files", so mistakes in it would never be reported.

    **Sources:** [TS: skipLibCheck](https://www.typescriptlang.org/tsconfig/#skipLibCheck), [TS: rootDir](https://www.typescriptlang.org/tsconfig/#rootDir). **Support:** direct (TS rules) + inference (trade-off). **Confidence:** medium.

16. **(b) Other schema libraries.**
    - **Valibot 1.6.0:** "Small bundle size starting at less than 700 bytes", with `import * as v from 'valibot'` at 1.44 kB. It claims "up to 95 %" smaller than Zod, but the Zod version in that comparison is not stated, and Zod Mini narrows the gap. Standard Schema since v1.0.
    - **ArkType 3.0.11:** "TypeScript `>=5.1`, including TypeScript 7". Standard Schema since v2.0. Bundle size not found.
    - **TypeBox 1.4.13** (`typebox`, "ESM only", "Developed against the TypeScript 7 native compiler"): builds JSON Schema objects and has its own JIT `Schema.Compile`. The README does not mention Standard Schema, and TypeBox is not on the standardschema.dev implementer list, so it would need an adapter for Nest's pipe [inference].
    - **Effect Schema:** listed as "⚠️ via adapter" (v3.13.0+).
    - Nest's docs and its sample use Zod, and its pipe works with any of them.

    **Sources:** [Valibot intro](https://valibot.dev/guides/introduction/), [ArkType setup](https://arktype.io/docs/intro/setup), [TypeBox README](https://github.com/sinclairzx81/typebox), [standardschema.dev/schema](https://standardschema.dev/schema), npm registry `latest` for each. **Support:** direct. **Confidence:** medium-high.

17. **(c) Standard Schema as the abstraction.** `StandardSchemaV1` exposes `~standard.validate(value)` and the `InferInput`/`InferOutput` type helpers. The project also defines a Standard JSON Schema interface with targets `"draft-2020-12"`, `"draft-07"` and `"openapi-3.0"`. Nest's pipe is typed against `StandardSchemaV1` (`exceptionFactory?: (issues: readonly StandardSchemaV1.Issue[]) => any`).
    [inference] Choosing Zod is therefore reversible: gateway code does not depend on Zod's API, only on the `schema` option. No extra wrapper is needed.
    **Sources:** [standardschema.dev](https://standardschema.dev/), `api/node_modules/@nestjs/common/pipes/standard-schema-validation.pipe.d.ts`. **Support:** direct + inference. **Confidence:** high.

18. **(d) Codegen.** AsyncAPI lists a "WebSockets binding" but no socket.io binding. OpenAPI does not apply, because there is no HTTP API.
    [inference] Generating the contract from a spec adds a toolchain and a second source of truth for two apps in one repo. Overkill.
    **Sources:** [asyncapi/bindings](https://github.com/asyncapi/bindings). **Support:** direct (bindings) + inference. **Confidence:** medium.

19. **(e) tRPC / oRPC / ts-rest.**
    - tRPC's WebSocket adapter is built on `ws` (`applyWSSHandler`, `WebSocketServer` from `ws`).
    - oRPC's adapters target ws, crossws, Bun, Deno, Cloudflare and uWebSockets.
    - Neither page mentions socket.io or NestJS.
    - ts-rest is REST, and its Nest peer range stops at 11.

    [interp] None of them fits Nest gateways over socket.io. Adopting one means replacing the transport or the framework.
    **Sources:** [tRPC WebSockets](https://trpc.io/docs/server/websockets), [oRPC WebSocket adapters](https://orpc.dev/docs/adapters/websocket), [npm @ts-rest/nest](https://registry.npmjs.org/@ts-rest/nest/latest). **Support:** direct + interpretation. **Confidence:** medium-high.

20. **(f) Prisma-generated types on the web.**
    - Prisma 7's `browser.ts` is meant "For using types in your frontend". It "Contains no transitive dependencies on Node.js or other server-only packages" and has no `PrismaClient`.
    - But the generated `internal/prismaNamespaceBrowser.ts` does `import * as runtime from "@prisma/client/runtime/index-browser"`. The web would need `@prisma/client` plus api's gitignored generated folder.
    - The schema has no models yet.
    - Generators exist: `zod-prisma-types@3.3.11` (peer `prisma` `^4…^7`, `zod` `^3.25.0 || ^4.0.0`) and `prisma-zod-generator@3.4.2` (deps `@prisma/*` `^7.9.0`).

    [inference] Using DB types as the wire format couples the protocol to table shape, while the board-UI research recommends per-player **redacted views** and a `legalActions` list. Those are deliberately not DB rows. Keep Prisma types inside api, and use generators, if at all, for DB-input validation only.
    **Sources:** [Prisma generators](https://www.prisma.io/docs/orm/prisma-schema/overview/generators), `api/src/generated/prisma/browser.ts`, `api/src/generated/prisma/internal/prismaNamespaceBrowser.ts`, npm registry for both generators, `.scratch/board-ui/research/board-rendering.md`. **Support:** direct + inference. **Confidence:** medium-high.

### E. Mechanics of sharing code in this layout

21. **Claim: pnpm workspace.**
    - "A workspace must have a `pnpm-workspace.yaml` file in its root."
    - The `workspace:` protocol makes pnpm "refuse to resolve to anything other than a local workspace package".
    - `sharedWorkspaceLockfile` defaults to true: "a single `pnpm-lock.yaml` file in the root… all dependencies of workspace packages will be in a single `node_modules`".
    - Recursive `run` goes "in topological order: dependencies run before their dependents".
    - For Docker, pnpm's documented monorepo recipe sets `injectWorkspacePackages: true`, `COPY . /usr/src/app`, then `pnpm install --frozen-lockfile`, `pnpm run -r build`, and `pnpm deploy --filter=app1 --prod /prod/app1`, built from the repo root.

    **Sources:** [pnpm workspaces](https://pnpm.io/workspaces), [pnpm recursive](https://pnpm.io/cli/recursive), [pnpm Docker](https://pnpm.io/docker). **Support:** direct. **Confidence:** high.

22. **Claim: `link:` vs `file:` without a workspace.**
    - "`pnpm add ./some-directory` records the dependency with the `link:` protocol. pnpm creates a symlink… the same as running `pnpm link`."
    - "`file:`… copies the directory into the virtual store and installs its dependencies."

    [inference] With `link:`, code in `shared/` that imports `zod` resolves it from `shared/`'s real path. That fails unless `shared/` has its own install, which would be a third lockfile and a second copy of Zod. With `file:`, edits are not visible until a reinstall, and the copy lives in `node_modules`, which Next does not compile by default (finding 23).
    **Sources:** [pnpm package sources](https://pnpm.io/package-sources). **Support:** direct + inference. **Confidence:** medium-high.

23. **Claim: Next.js / Turbopack.**
    - "Turbopack transpiles workspace packages (npm, pnpm, or Yarn workspaces) in your monorepo automatically". `transpilePackages` is needed when "A `node_modules` dependency ships raw TypeScript", because "Next.js does not compile code inside `node_modules` by default".
    - `turbopack.root` is detected by looking for `pnpm-lock.yaml` and similar lockfiles. "Files outside of the project root are not resolved." Linked dependencies outside the root need the root moved to a common parent, or `experimental.turbopackAdditionalRoots`.
    - `experimental.turbopackAdditionalRoots` was added in 16.4.0. It only follows symlinks: "Additional roots can only be crossed at symlink boundaries. Direct relative imports that escape a root are unsupported."

    **Sources:** [Next: transpilePackages](https://nextjs.org/docs/app/api-reference/config/next-config-js/transpilePackages) (lastUpdated 2026-05-27), [Next: turbopack](https://nextjs.org/docs/app/api-reference/config/next-config-js/turbopack) (lastUpdated 2026-12-15). **Support:** direct.
    [inference] A TS path alias like `"@shared/*": ["../shared/*"]` is a relative escape and will not resolve with today's lockfile-detected root (`web/`). In a root workspace the lockfile moves to the repo root, so the detected root moves with it. **Confidence:** high (direct parts), medium (inference).

24. **Claim: standalone output and tracing.** "The project directory is used for tracing by default… any files outside of that folder will not be included. To include files outside of this folder you can set `outputFileTracingRoot`". When it points higher, files are copied relative to that root, for example `.next/standalone/packages/web-app/.env`.
    **Sources:** [Next: output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output) (lastUpdated 2026-12-01). **Support:** direct.
    [inference] Shared code that is bundled into client or server chunks needs no runtime tracing. In a workspace, set `outputFileTracingRoot` to the repo root anyway, and expect `server.js` at `.next/standalone/web/server.js` [unverified]. **Confidence:** medium.

25. **Claim: TypeScript `rootDir`.**
    - In TS 6 "the default `rootDir` will always be the directory containing the `tsconfig.json` file". The api sets `./src` explicitly.
    - `rootDir` "enforces that all files which need to be emitted are underneath the `rootDir` path", and "does not affect which files become part of the compilation".

    **Sources:** [TS: rootDir](https://www.typescriptlang.org/tsconfig/#rootDir), [TS 6.0 release notes](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html). **Support:** direct.
    [inference] The api's `tsc` (`nest build`) cannot compile shared **`.ts` source**, whether reached by a relative import or by a symlinked workspace package whose `exports`/`types` point at `.ts`: the file would need emitting outside `src`. It can consume a package that ships **built `.js` plus `.d.ts`**. Nest 12's CLI also offers `--builder rspack` with `--bundle-dependencies` ([Nest CLI usage](https://docs.nestjs.com/cli/usages.md), direct), which might bundle TS source instead [unverified]. **Confidence:** high (rule), medium (consequence).

26. **Claim: Node type stripping.** It "is now stable" and "enabled by default", but "Node.js refuses to handle TypeScript files inside folders under a `node_modules` path". Imports need `.ts` extensions, and enums, parameter properties and decorators are not supported.
    **Sources:** [Node: TypeScript](https://nodejs.org/api/typescript.html). **Support:** direct.
    [inference] Shipping `shared/` as raw TS to the api runtime breaks once `pnpm deploy` copies it under `node_modules`. Pre-build it. **Confidence:** medium-high.

27. **Claim: TS 6 (api) vs TS 7 (web).**
    - TS 6.0 is "a significant transition release, designed to prepare developers for TypeScript 7.0".
    - "Practically any TypeScript code that compiles cleanly with TypeScript 6.0 (with the `stableTypeOrdering` flag on, and without any `ignoreDeprecations` flag set) should compile identically in TypeScript 7.0."
    - TS 7.0 "does not ship with an API", and tools that embed TypeScript "can only currently rely on TypeScript 6.0". This is why `@nestjs/cli` keeps the api on 6.
    - In 6.0, `baseUrl` is deprecated; use `paths` with explicit `./` prefixes.

    **Sources:** [TS 6.0 notes](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html), [Announcing TS 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/), [npm typescript latest = 7.1.2](https://registry.npmjs.org/typescript/latest). **Support:** direct.
    [inference] Build `shared/` with TS 6 and no deprecated flags. Its `.d.ts` output and its source are then valid for both apps. **Confidence:** medium-high.

28. **Claim: Docker without a root context.** Compose `additional_contexts` "defines a list of named contexts the image builder should use", and a Dockerfile reads a named context through `--from=name`, for example `COPY --from=project myfile /`.
    [inference] This keeps per-app contexts, but only helps when `shared/` needs no install of its own. In a workspace the single lockfile lives at the root, so the build context must be the root anyway.
    **Sources:** [Compose build reference](https://docs.docker.com/reference/compose-file/build/), [docker buildx build --build-context](https://docs.docker.com/reference/cli/docker/buildx/build/). **Support:** direct + inference. **Confidence:** medium.

29. **Threshold [inference].** A shared package earns its setup cost when at least one of these holds:
    - an object payload is built on one side and read on the other (game actions, per-player views, `legalActions`);
    - the same payload type would otherwise be written in both apps;
    - there are about three or more events.

    With today's single `hello: string → string` event, the setup changes cost more than they save. For this board game the threshold is the first real game event. **Confidence:** medium (judgement).

## Contradictions

- **Do global pipes apply to gateways?** The Nest 12 docs say "Global pipes registered with `app.useGlobalPipes()` or the `APP_PIPE` token apply to gateways as well" ([WebSocket pipes](https://docs.nestjs.com/websockets/pipes.md)). In 2019 the maintainer quoted the docs as "the useGlobalPipes() method doesn't set up pipes for gateways and micro services" (Nest 6.9, [issue #3475](https://github.com/nestjs/nest/issues/3475)), and the current Pipes chapter is silent on gateways. Resolution: bind the pipe at the gateway with `@UsePipes(...)`, as the WebSocket docs example does. That is correct under either reading.
- **Error payload shape.** The exception-filter docs show `{ status: 'error', message, cause }` and say an object passed to `WsException` is emitted "as is". The Validation docs' example `new WsException(issues.map(...))` passes an **array**, so the client receives a bare array with no `status` or `cause`. Both statements are true. Pick one shape (a string message, or an object you define) and type the `exception` event accordingly.
- **Valibot vs Zod size.** Valibot claims "up to 95 %" smaller than Zod. Zod's own Mini page shows Mini at 2.12 kB against regular Zod's 5.91 kB. The baselines differ, so neither figure transfers to this app. Irrelevant if the web imports types only.

## Missing evidence

- Whether a Nest exception filter can reach the socket.io ack callback (for example through `host.getArgByIndex(2)`) to answer a failed validation through the ack instead of the `exception` event. Not checked.
- Whether `nest build --builder rspack --bundle-dependencies` compiles a workspace package's raw TS source. That would remove the `shared/` build step for the api. Not checked.
- The exact standalone layout (`server.js` path) and whether `outputFileTracingRoot` defaults to the detected Turbopack root when the lockfile is at the repo root. The output docs do not say.
- How Turbopack treats a `link:`-symlinked package whose real path is outside `node_modules` and outside the root, beyond the documented `turbopackAdditionalRoots`. Not tested.
- ArkType bundle size, and whether TypeBox 1.x implements `~standard`. Neither appears in the primary pages read.
- The Zod JSON Schema page's "Introduced in zod@…" version is obfuscated in the fetched page. The function itself is documented.

## Sources

**Kept**
- NestJS docs: [Validation](https://docs.nestjs.com/application/validation.md), [WebSocket pipes](https://docs.nestjs.com/websockets/pipes.md), [WebSocket exception filters](https://docs.nestjs.com/websockets/exception-filters.md), [Gateways](https://docs.nestjs.com/websockets/gateways.md), [Pipes](https://docs.nestjs.com/pipes.md), [CLI usage](https://docs.nestjs.com/cli/usages.md). These are the current v12 behaviour.
- Installed Nest 12.7.6 source: `api/node_modules/@nestjs/common/pipes/standard-schema-validation.pipe.d.ts`, `.../pipes/index.js`, `api/node_modules/@nestjs/websockets/decorators/message-body.decorator.d.ts`, `.../subscribe-message.decorator.d.ts`, `.../exceptions/base-ws-exception-filter.js`. These are the ground truth for the exact versions in use.
- Zod: [zod.dev](https://zod.dev/), [Zod Mini](https://zod.dev/packages/mini), [JSON Schema](https://zod.dev/json-schema), [library authors](https://zod.dev/library-authors), [llms.txt](https://zod.dev/llms.txt), [core source](https://raw.githubusercontent.com/colinhacks/zod/main/packages/zod/src/v4/core/schemas.ts), [npm latest 4.6.7](https://registry.npmjs.org/zod/latest).
- [socket.io TypeScript](https://socket.io/docs/v4/typescript/): event-map generics.
- [standardschema.dev](https://standardschema.dev/) and [implementer list](https://standardschema.dev/schema).
- [Valibot intro](https://valibot.dev/guides/introduction/), [ArkType setup](https://arktype.io/docs/intro/setup), [TypeBox README](https://github.com/sinclairzx81/typebox), and npm registry `latest` for valibot, arktype, typebox, nestjs-zod, @ts-rest/nest, zod-prisma-types and prisma-zod-generator.
- pnpm: [workspaces](https://pnpm.io/workspaces), [package sources](https://pnpm.io/package-sources), [recursive](https://pnpm.io/cli/recursive), [Docker](https://pnpm.io/docker).
- Next.js: [transpilePackages](https://nextjs.org/docs/app/api-reference/config/next-config-js/transpilePackages), [turbopack](https://nextjs.org/docs/app/api-reference/config/next-config-js/turbopack), [output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output).
- TypeScript: [rootDir](https://www.typescriptlang.org/tsconfig/#rootDir), [skipLibCheck](https://www.typescriptlang.org/tsconfig/#skipLibCheck), [6.0 notes](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html), [Announcing 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/).
- [Node.js TypeScript](https://nodejs.org/api/typescript.html), [Prisma generators](https://www.prisma.io/docs/orm/prisma-schema/overview/generators), [tRPC WebSockets](https://trpc.io/docs/server/websockets), [oRPC WebSocket adapters](https://orpc.dev/docs/adapters/websocket), [asyncapi/bindings](https://github.com/asyncapi/bindings), and the Docker docs for [compose build](https://docs.docker.com/reference/compose-file/build/) and [buildx --build-context](https://docs.docker.com/reference/cli/docker/buildx/build/).

**Rejected or deprioritized**
- Web search result snippets: used only to find pages. The output was truncated, and every claim above comes from a fetched original.
- Turborepo's "internal packages" guide: a good description of built vs source packages, but it is not one of this task's tools. Its idea is covered by the TS `rootDir` and Node type-stripping rules instead.
- Third-party blog posts comparing Zod, Valibot and ArkType: not primary, and size numbers go stale with every release.
- GitHub issue #3475 (2019): kept only to record the gateway global-pipe contradiction. It describes Nest 6 behaviour.

## Next steps

- When the first game event is designed, prototype the workspace move on a branch and check three things:
  1. `pnpm -r build` order;
  2. `nest build` against `shared/dist/*.d.ts`;
  3. the `next build` standalone path, and the `docker compose up --build` images.
- Check whether `--builder rspack` can consume `shared/` source directly, which would remove the shared build step for the api.
- Write an ADR when the workspace move happens, since it reverses the documented "not a pnpm workspace" decision in `AGENTS.md`.

## Recommendation for this repo

### Now: one `hello` event, no shared package

1. **Library:** Zod 4 (`zod`, regular API, not Mini), in **`api/` only**: `pnpm add zod` from `api/`. Don't add `nestjs-zod`, `class-validator` or any contract framework.
2. **Validation:** in `api/src/main.ts`, define the schema next to the gateway and bind Nest's built-in pipe **at the gateway**:
   ```ts
   const helloSchema = z.string().max(100).optional();

   @WebSocketGateway()
   @UsePipes(new StandardSchemaValidationPipe({
     exceptionFactory: (issues) => new WsException(issues.map((issue) => issue.message).join("; ")),
   }))
   class AppGateway {
     @SubscribeMessage("hello")
     hello(@MessageBody({ schema: helloSchema }) name: z.output<typeof helloSchema>): string { … }
   }
   ```
   This sets the pattern every later event copies. Validation is required only for client→server payloads.
3. **Web:** no dependency changes. Optionally add `socket.on("exception", …)`, or use `socket.timeout(5000).emitWithAck("hello", …)`, so a rejected payload surfaces instead of the ack silently never firing.
4. **Files that change:** `api/package.json`, `api/pnpm-lock.yaml`, `api/src/main.ts`. Nothing outside `api/`.

### When the first structured game event lands: add `shared/` in a root pnpm workspace

- **Where:**
  - `shared/` at the repo root: `package.json` (`"type": "module"`, `"exports": { ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" } }`, dependency `zod`, devDependency `typescript` 6.x, `"build": "tsc"`);
  - `shared/tsconfig.json` (`module`/`moduleResolution` `nodenext`, `declaration`, `outDir: dist`, `strict`);
  - `shared/src/index.ts`.
- **Contents:**
  - Zod schemas for every client→server payload;
  - types for server→client payloads (plain TS or `z.infer`);
  - `ClientToServerEvents` / `ServerToClientEvents`, written with `z.input<…>` for what clients send, including the `exception` event shape.
  - No Prisma types and no DB shapes.
- **Consumers:**
  - api: `"shared": "workspace:*"`; the gateway imports schemas and types and annotates `@WebSocketServer()` / `@ConnectedSocket()` with the maps.
  - web: `"shared": "workspace:*"`, with **`import type` only**, so no Zod in the browser bundle, and `io(...) as Socket<ServerToClientEvents, ClientToServerEvents>`.
- **Repo changes:**
  - root `pnpm-workspace.yaml` (`packages: [api, web, shared]`, plus `allowBuilds`/`overrides` moved from `api/pnpm-workspace.yaml`, which is then deleted);
  - a root `package.json`;
  - one root `pnpm-lock.yaml` replacing both app lockfiles;
  - `compose.yaml` with `context: .` and `dockerfile: api/Dockerfile` / `web/Dockerfile`;
  - a root `.dockerignore`;
  - Dockerfiles that install from the root, run `pnpm -r build`, and use `pnpm deploy --filter=api --prod` for the api;
  - `outputFileTracingRoot` set to the repo root in `web/next.config.ts`, plus the new standalone path;
  - an update to the root `AGENTS.md`, and an ADR.
- **Why a pre-built `dist/` and not raw TS:** the api's `tsc` cannot emit files outside `rootDir: ./src`, and Node will not type-strip `.ts` under `node_modules` after `pnpm deploy`. Building with TS 6 keeps the output valid for both the TS 6 api and the TS 7 web.
- **Why a workspace and not `link:`/`file:`/path aliases/`additional_contexts`:** `shared/` imports `zod`, so it needs its own dependency resolution. Only a workspace provides that without a third lockfile. A workspace also gets Turbopack's automatic transpilation and pnpm's documented Docker recipe.

### Defer until a concrete need appears

- Zod Mini: only if the web ever bundles schemas and bundle size matters.
- Client-side validation of server messages.
- `z.toJSONSchema`, AsyncAPI or OpenAPI codegen.
- Prisma→Zod generators.
- tRPC, oRPC or ts-rest.
- Switching to Valibot or ArkType (cheap later, because Nest's pipe accepts any Standard Schema).
- `experimental.turbopackAdditionalRoots`.
- The rspack builder for the api.
