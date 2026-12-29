As of 2026-12-29

# Research: How to split a multi-game turn-based board-game site (lobby + many games) into services

## Question

`web/` is Next.js 16, React 19, Tailwind 4 and socket.io-client. `api/` is NestJS with one socket.io gateway (`AppGateway`), Prisma 7 and PostgreSQL 18. The server is authoritative, docker compose runs everything, and the team is small. The first screen is a lobby showing rooms, the players in them, and the game each room will play. How should lobby and games be split into services?

The options compared are:
- **(A)** one web app and one api, with each game as a module behind a shared rules interface;
- **(B)** a lobby service plus a separate web/api per game;
- **(C)** alternatives: a generic game server that loads rule modules, per-room actors, micro-frontends, a rules library shared by client and server, or a hosted backend.

**Short answer:** go with **(A), a modular monolith**. Keep one Next.js app and one NestJS api. Put each game in its own folder that exports a **pure, deterministic rules object**: `setup` / `view(state, player) → {view, legalActions}` / `action`. Register it in a game registry. After every move, persist the match state as JSON in Postgres, plus an action log. This is how Rally the Troops (one server process, many `rules.js` modules) and Board Game Arena (one platform; each game is a `Game.php` + `Game.js` project; "nothing is kept in memory between moves") are built.

Per-game services (B) pay Fowler's "microservice premium" with nothing to show for it at this size. Real-time game servers (Colyseus, Nakama) and per-room actors (Durable Objects/PartyKit) solve **in-memory, tick-based** state, and turn-based play doesn't need that. Keep three seams now: the pure rules interface, DB-persisted state, and socket.io rooms named by match id. They make a later split (more api replicas, a websocket edge, or one game peeled off) cheap. Split only on the triggers listed below.

Evidence labels: **[direct]** means the source says or shows it. **[interp]** means my reading of the source. **[inference]** means my own reasoning. **[unverified]** means I could not confirm it from a primary source.

---

## How existing multi-game platforms do it

### Rally the Troops (RTT): one process, rules modules loaded by the server
- **Architecture.** "a single server process storing all data in an sqlite database. This server handles both HTTP requests for the 'meta-site' and websocket requests for the rules when playing a game." The meta-site is login, game lists, create-game and the "join" page. [direct] [RTT: Architecture](https://www.rally-the-troops.com/docs/overview/architecture.md)
- **A module is a directory.**
  - "A module consists of a directory containing certain mandatory files which are loaded by the server." It lives in `public/<title_id>/` and is registered with a `title.sql` row. Installing one means "source it into the database and restart the server program".
  - "The rules.js script is loaded by the server." It exports `scenarios`, `roles`, `setup`, `static_view`, `view`, `action` and `query`.

  [direct] [RTT: Module overview](https://www.rally-the-troops.com/docs/overview/module.md). The exact loading code (`require`?) is [unverified], because git.rally-the-troops.com returns 401.
- **Shared concerns live in the platform.** "The client code for connecting to the server, sending actions, and managing the player list, game log, chat, and notes is shared between all modules." [direct] [RTT: Architecture](https://www.rally-the-troops.com/docs/overview/architecture.md)
- **State is stored in the DB as JSON, with a replay log.**
  - `games(title_id, status, active, …)` and `game_state(game_id, state text)`, where state is "a JSON blob".
  - `game_replay(game_id, replay_id, role, action, arguments)` is used for replay and "to patch running games when fixing bugs".

  [direct] [RTT: Database](https://www.rally-the-troops.com/docs/overview/database.md)

### Board Game Arena (BGA): one platform, a per-game project on a shared framework
- **What a project contains.** "BGA provides a framework to help you build your game and integrate it into BGA." "Each project has a namespaced `modules/php/Game.php` as its back-end entry point, and a `dbmodel.sql` file to create custom database tables if needed." [direct] [BGA: How projects and the framework work](https://doc.studio.boardgamearena.com/get-started/projects-and-framework/)
- **Stateless between moves.** "Each move is stored in the database, and nothing is kept in memory between moves." "The framework provides a built-in game state machine." [direct] (same page)
- **Files per game.** `Game.php` (rules, persistence, notifications), `States/` classes, `dbmodel.sql` ("When this file changes it requires restart of the game. If game was already in production it requires migration"), `gameinfos.jsonc` (name, player count), `modules/js/Game.js` (UI) and game CSS. [direct] [BGA wiki: Studio file reference](https://en.doc.boardgamearena.com/Studio_file_reference)
- **Interpretation.** BGA is option A at very large scale: one platform owns players, tables and the shell, and each game is a module written against a framework contract. [interp] Whether BGA runs games in separate processes or databases per table is not stated in the pages I read. [unverified]

### Lichess: the one well-known split, made later for scale
- In 2019, "to deal with the growing number of players … WebSocket connections are now handled by a separate server, *lila-ws*." "*lila* and *lila-ws* communicate using Redis pubsub."
- The stated benefits: "The main server no longer has to play ping-pong with individual connections … efficiently let *lila-ws* broadcast messages to all spectators", and "In the future this should also make server updates smoother". The split also "enabled many dependency upgrades".

[direct] [Lichess: End of Year Update 2019](https://lichess.org/@/Lichess/blog/lichess-end-of-year-update-2019/XgttDRAA), [lila-ws README](https://github.com/lichess-org/lila-ws) (`lila <-> redis <-> lila-ws <-> websocket <-> client`)

Lichess split along the **transport** axis (websocket edge vs. logic), not per game. [interp]

## Frameworks and platforms (option C)

- **boardgame.io: one server, many games, lobby built in.**
  - `Server({ games: [game1, game2, ...], db })`. With no `db`, "an in-memory implementation is used". [direct] [bgio Server](https://raw.githubusercontent.com/boardgameio/boardgame.io/main/docs/documentation/api/Server.md)
  - The Lobby REST API is hosted "on the same port", with routes `GET /games` and `GET /games/{name}`, and `POST /games/{name}/create|{id}/join|leaveSlot|leaveGame`. [direct] [bgio Lobby](https://raw.githubusercontent.com/boardgameio/boardgame.io/main/docs/documentation/api/Lobby.md)
  - Storage adapters: FlatFile, plus third-party Postgres, Firebase and Azure. Horizontal scaling is not covered on the storage page. [direct] [bgio storage](https://raw.githubusercontent.com/boardgameio/boardgame.io/main/docs/documentation/storage.md)
  - Rules run on both sides: "clients … also run the game in parallel (this is called an optimistic update) … it is overridden by the master". This "may need to be disabled" for moves that touch secret state. [direct] [bgio multiplayer](https://raw.githubusercontent.com/boardgameio/boardgame.io/main/docs/documentation/multiplayer.md)
  - Release and maintenance status: [unverified] (the releases page failed to extract).
- **Colyseus: room types in one server, rooms pinned to a process.**
  - `defineServer({ rooms: { chat: defineRoom(ChatRoom), battle: defineRoom(BattleRoom) } })`. [direct] [Colyseus server](https://docs.colyseus.io/server)
  - The matchmaker returns a "seat reservation". `filterBy`, plus a built-in `LobbyRoom` ("A live listing of available rooms"), fed by `enableRealtimeListing()`. [direct] [Colyseus matchmaker](https://docs.colyseus.io/matchmaker)
  - Scaling: "Redis is required for scaling" (`RedisPresence`, `RedisDriver`). "Each Room belongs to a single Colyseus process." Clients "connect directly to the process that created the room" via a per-process `publicAddress`. With PM2, "DO NOT use 'cluster' mode". [direct] [Colyseus scalability](https://docs.colyseus.io/scalability)
- **Nakama: one runtime, many match handlers, match state in node memory.**
  - The runtime loads `.lua`, `.so` and `.js` from `data/modules` "as part of the startup sequence". [direct] [Nakama server framework](https://heroiclabs.com/docs/nakama/server-framework/introduction/)
  - "a game may have multiple modes of play … you may need multiple match handlers - one for each game mode." Each handler needs 7 functions, and the match loop runs at a tick rate.
  - "Nakama exposes an in-memory region for authoritative matches"; "The match handler and state of a given match is stored on a particular Nakama instance".

  [direct] [Nakama authoritative multiplayer](https://heroiclabs.com/docs/nakama/concepts/multiplayer/authoritative/)
- **Durable Objects and PartyKit: one actor per room.**
  - A DO "uniquely combines compute with storage", has a "globally-unique name", is "single-threaded", and can coordinate "participants in a chat room or a multiplayer game". WebSocket Hibernation avoids billing while idle. [direct] [Cloudflare: What are Durable Objects](https://developers.cloudflare.com/durable-objects/concepts/what-are-durable-objects/)
  - PartyKit: "Each PartyKit server … is backed by a Cloudflare Durable Object". The same `id` is always routed to the same room. [direct] [PartyKit: How it works](https://docs.partykit.io/how-partykit-works/)
  - PartyKit's current product status after joining Cloudflare: [unverified].
- **Next.js Multi-Zones (micro-frontends).**
  - Multi-zones "separate a large application on a domain into smaller Next.js applications that each serve a set of paths". Each zone needs an `assetPrefix` and rewrites.
  - Cost: moving between zones "will perform a hard navigation", and cross-zone links must use `<a>`, not `<Link>`.
  - Code sharing goes through a monorepo or npm packages.

  [direct] [Next.js: Multi-zones](https://nextjs.org/docs/app/guides/multi-zones). Module federation and iframe-per-game: not researched. [unverified]

## Scaling and splitting mechanics (for our stack)

- **Socket.IO across nodes.**
  - Sticky sessions are needed for HTTP long-polling. "When you configure the Socket.IO client to not use HTTP long-polling (using only WebSocket …), sticky sessions are no longer required."
  - Cross-node broadcast needs an **adapter**: Redis, Redis Streams, **Postgres**, MongoDB, Cluster, and others.

  [direct] [Socket.IO: Using multiple nodes](https://socket.io/docs/v4/using-multiple-nodes/). Our clients already use `transports: ["websocket"]` (see `AGENTS.md`).
- **NestJS adapter.** Extend `IoAdapter` with `createAdapter(pubClient, subClient)` for "multiple load-balanced instances". You must also either use websocket-only clients or sticky sessions: "Redis alone is not enough". [direct] [NestJS: WebSocket adapter](https://docs.nestjs.com/websockets/adapter)
- **NestJS modules as boundaries.** "A module **encapsulates** its providers by default … A module's exported providers form its public interface, or API." Dynamic modules are "configured at runtime". [direct] [NestJS: Modules](https://docs.nestjs.com/modules)
- **NestJS monorepo mode** holds several apps plus libraries, and apps share the monorepo-wide `package.json`. "The **only** effect of this choice is how your projects are composed and how build artifacts are generated." [direct] [NestJS: Monorepo](https://docs.nestjs.com/cli/monorepo)
- **NestJS microservices.** "a microservice is fundamentally an application that uses a different **transport** layer than HTTP" (TCP default, plus Redis, NATS, MQTT and others). [direct] [NestJS: Microservices](https://docs.nestjs.com/microservices/basics)

## Architecture guidance

- **Monolith first.** "Almost all the successful microservice stories have started with a monolith that got too big and was broken up." Also: "even experienced architects … have great difficulty getting boundaries right at the beginning". His suggested path is to "start with a monolith and gradually peel off microservices at the edges". [direct] [Fowler: MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html)
- **Microservice premium.** "don't even consider microservices unless you have a system that's too complex to manage as a monolith." [direct] [Fowler: MicroservicePremium](https://martinfowler.com/bliki/MicroservicePremium.html)
- **Shopify.**
  - They rejected microservices because of "multiple different test & deployment pipelines … infrastructural overhead for each service" and network calls that add "latency and decreases reliability".
  - Instead they built components, each with "a clean dedicated interface … through a public API and took exclusive ownership of its associated data", and checked the boundaries in CI with the Wedge tool.

  [direct] [Shopify Engineering: Deconstructing the Monolith](https://shopify.engineering/deconstructing-monolith-designing-software-maximizes-developer-productivity) (no date in the extracted text)

## Comparison

| Concern | **A: modular monolith** (1 web + 1 api, games as modules) | **B: lobby + web/api per game** | **C1: lobby + generic game server** (bgio / Colyseus / Nakama) | **C2: per-room actors** (Durable Objects / PartyKit) | **C3: micro-frontends** (multi-zones / MF / iframe) |
|---|---|---|---|---|---|
| Dev effort, small team | Lowest. Uses the existing compose, gateway and Prisma [inference] | Highest: N+1 deploy units, cross-service room↔match handshake [inference] | Medium: adopt the framework's room/lobby model and drop or bridge the Nest gateway [inference] | Medium–high: new runtime (workerd), new deploy target [inference] | Frontend only. Adds rewrites, `assetPrefix`, hard navigations [direct, Next docs] |
| Adding a game | One rules folder + one board component + a registry entry (the RTT/BGA pattern) | A new service pair, its CI, compose entry and routing | A new room type or handler (Colyseus `rooms` map, Nakama `RegisterMatch`, bgio `games: []`) [direct] | A new DO class or party | A new zone app per game |
| Deploy / ops | 3 containers as today | Grows linearly with games | +1 server, + Redis to scale (Colyseus) [direct] | Managed edge, vendor-specific | N Next builds |
| Where state lives | Postgres JSON per match, loaded per move (RTT/BGA) [direct] | Per service | **Process memory**, pinned to a process/node (Colyseus, Nakama) [direct]. bgio: in-memory unless `db` is given [direct] | Memory + storage colocated in the actor [direct] | n/a |
| Horizontal scale | N api replicas + socket.io adapter (Postgres or Redis), websocket-only, no sticky sessions [direct, Socket.IO] | Per game | Room-aware routing: seat reservation + per-process `publicAddress` [direct] | Platform routes by room id [direct] | n/a |
| Fault isolation | Weak: a rules bug that loops blocks the Node event loop for every game [inference]. Throws can be caught per action | Strong per game | Process-level, same as A unless games are sharded | Per room | Per zone (UI only) |
| Shared concerns (auth, identity, presence, chat, reconnect, ratings/history) | Written once (RTT shares player list, log, chat, notes [direct]) | Duplicated, or a shared auth/presence service needed [inference] | Room listing built in (Colyseus `LobbyRoom`, bgio Lobby API [direct]). Colyseus "presence" is internal pub/sub, not user presence [interp]. Nakama accounts/chat [unverified]. Ratings/history are yours | Built by you per actor, plus a separate global lobby [inference] | Shell must be duplicated per zone or shared via a package [direct, Next docs] |
| UI consistency | High: one shell and one design system | Drifts unless enforced | Same as A on the web side | Same as A on the web side | Lower: each zone is a separate app; cross-zone hard reload [direct] |
| Tech freedom per game | Low (TS/Nest) | Full | Framework language (TS; Nakama Go/Lua/JS [direct]) | JS/TS on workerd | Full on the frontend |
| Testing | Pure rules = plain unit tests; replay log = regression tests (RTT patches games by replaying [direct]) | Contract tests between lobby and each game | Framework test harnesses [unverified] | Platform emulator [unverified] | E2E across zones |

## Recommendation for this repo

**Build A now.** It matches RTT and BGA, both of which host many turn-based games on one platform, and it matches Fowler's and Shopify's guidance. [interp]

1. **api: one NestJS app with three Nest modules.**
   - `LobbyModule`: rooms, seats, the chosen `gameId`, ready/start.
   - `MatchModule`: load the match, apply an action, save, broadcast.
   - `GamesModule`: a static `Record<gameId, GameRules>` registry.

   Keep the one socket.io gateway. Use socket.io rooms `lobby` and `match:<matchId>`. Emit the per-player redacted view to each socket, because views can hide information. [inference]
2. **Rules interface.** This is the key seam. It is pure TypeScript with no Nest, Prisma or socket imports, modelled on RTT's `rules.js` exports. [interp]

   ```ts
   export interface GameRules<State, Action> {
     id: string;
     minPlayers: number;
     maxPlayers: number;
     setup(players: string[], options: unknown, seed: number): State;
     view(state: State, player: string | null): { view: unknown; legalActions: Action[] };
     action(state: State, player: string, action: Action): State;
     result(state: State): { winners: string[] } | null;
   }
   ```

   Make rules deterministic, with a seeded RNG kept in state, so the action log can replay and patch games the way RTT does. [inference]
3. **State in Postgres, not memory.**
   - Store `Match { id, roomId, gameId, state Json, version Int }` and `MatchAction { matchId, seq, player, action Json }`.
   - Each move does load → `rules.action` → `UPDATE … WHERE version = n` → broadcast. This is BGA's "nothing is kept in memory between moves" model [direct], applied here.
   - The optimistic `version` check lets several api replicas handle moves without sticky routing or locks in memory. [inference]
   - Reconnecting means: rejoin `match:<id>`, then receive the current `view`. No resync protocol is needed. [inference]
4. **web: one Next.js app.**
   - `/` is the lobby. `/play/[matchId]` is a shared shell: players, log, chat, reconnect banner (RTT's `client.js` role).
   - The shell lazily loads `games/<gameId>/Board.tsx` via a static `gameId → dynamic(import)` map. Per-game JS is then split out of the lobby bundle without multi-zones. [inference]
   - The client gets no rules. It highlights `legalActions` only, the RTT model, as also recommended in `../../board-ui/research/board-rendering.md`.
5. **Don't build these now:** Redis, a socket.io adapter, `worker_threads`, an Nx/Nest monorepo, a `gameServerUrl` routing field, or client-side optimistic rules. Each one has a trigger below.

**Triggers that justify splitting, and the cheapest step for each.**

| Trigger (observed, not anticipated) | First step | Further step |
|---|---|---|
| One api process cannot hold the connections or CPU | More api replicas + `@socket.io/postgres-adapter` or the Redis adapter. Websocket-only already removes sticky sessions [direct] | — |
| A game's rules or a bot AI is CPU-heavy and stalls other games | Run that game's `rules.action` in a `worker_threads` pool with a timeout [inference] | Peel that game into its own worker service behind the same `GameRules` contract over a queue or NestJS microservice transport |
| api deploys drop every player's socket and it hurts | Client auto-reconnect + rejoin. State is in the DB, so nothing is lost [inference] | lila-ws pattern: a thin websocket edge talking to the logic over Redis pub/sub [direct, Lichess] |
| A game needs real-time ticks (not turn-based) | Keep that match in memory on one node and route by `matchId` | Colyseus or Nakama for those games only |
| A game must be written in another language, or comes from an existing engine | Separate service implementing `setup/view/action` over HTTP | — |
| Separate teams per game with conflicting release cadence | Nest monorepo (`apps/` + `libs/`) | Per-game services / Next multi-zones (B/C3) |

**Seams to keep now so a split is cheap:**
- the pure `GameRules` interface;
- state and the action log in Postgres, keyed by `matchId`;
- all game traffic addressed by `matchId` (socket.io room `match:<id>`), never by node-local references;
- the lobby only knows `gameId` plus each game's metadata (`minPlayers`/`maxPlayers`/options), never game internals.

## Open questions

- Are hidden-information games planned? They decide whether per-socket redacted views are required from day one. My assumption is yes, as in RTT. [inference]
- Are bots or AI opponents needed? That is the most likely first trigger for a CPU split.
- Is any game real-time or timed (chess-style clocks)? Clocks can be timestamps checked on the next action, with no tick loop. [inference]
- Should spectators and the lobby live list use the same gateway? That is fine at small scale; Lichess split it out only for scale. [interp]

## Contradictions

- **In-memory vs. DB state.** Colyseus pins each room to a process ("Each Room belongs to a single Colyseus process"), and Nakama keeps match state "in-memory" on one node. BGA keeps "nothing … in memory between moves", and RTT stores state as a JSON blob per game. Both approaches are valid. The in-memory model serves real-time ticks; the DB model fits turn-based play and removes routing problems. [interp]
- **How to reach the right node.** Socket.IO says websocket-only removes the need for sticky sessions. NestJS stresses "Redis alone is not enough" (you still need websocket-only or sticky sessions). Colyseus avoids sticky sessions with a per-process `publicAddress` instead, because its room state is local. These don't conflict, but they reflect different state models.
- **Rules on the client.** boardgame.io runs rules on clients for optimistic updates, with caveats for secret state. RTT sends `legalActions` and keeps rules server-only. For our server-authoritative app with hidden information, the RTT model is simpler. [interp]
- **Why Lichess split.** The primary source gives scale ("growing number of players") and future "smoother" updates. Claims in secondary write-ups, such as restarting lila without disconnecting players, were not found in the primary post. [unverified]

## Sources

**Kept**
- RTT docs: [architecture](https://www.rally-the-troops.com/docs/overview/architecture.md), [module](https://www.rally-the-troops.com/docs/overview/module.md), [database](https://www.rally-the-troops.com/docs/overview/database.md). Primary source for a one-process multi-game platform.
- BGA: [How projects and the framework work](https://doc.studio.boardgamearena.com/get-started/projects-and-framework/), [Studio file reference](https://en.doc.boardgamearena.com/Studio_file_reference). Primary source for per-game modules on one framework and for stateless moves.
- Lichess: [End of Year Update 2019](https://lichess.org/@/Lichess/blog/lichess-end-of-year-update-2019/XgttDRAA), [lila-ws README](https://github.com/lichess-org/lila-ws). The primary rationale for the websocket split.
- boardgame.io raw docs: [Server](https://raw.githubusercontent.com/boardgameio/boardgame.io/main/docs/documentation/api/Server.md), [Lobby](https://raw.githubusercontent.com/boardgameio/boardgame.io/main/docs/documentation/api/Lobby.md), [storage](https://raw.githubusercontent.com/boardgameio/boardgame.io/main/docs/documentation/storage.md), [multiplayer](https://raw.githubusercontent.com/boardgameio/boardgame.io/main/docs/documentation/multiplayer.md).
- Colyseus: [server](https://docs.colyseus.io/server), [matchmaker](https://docs.colyseus.io/matchmaker), [scalability](https://docs.colyseus.io/scalability).
- Nakama: [authoritative multiplayer](https://heroiclabs.com/docs/nakama/concepts/multiplayer/authoritative/), [server framework](https://heroiclabs.com/docs/nakama/server-framework/introduction/).
- [Socket.IO: using multiple nodes](https://socket.io/docs/v4/using-multiple-nodes/).
- NestJS: [WebSocket adapter](https://docs.nestjs.com/websockets/adapter), [modules](https://docs.nestjs.com/modules), [monorepo](https://docs.nestjs.com/cli/monorepo), [microservices](https://docs.nestjs.com/microservices/basics).
- [Next.js: multi-zones](https://nextjs.org/docs/app/guides/multi-zones).
- [Cloudflare: What are Durable Objects](https://developers.cloudflare.com/durable-objects/concepts/what-are-durable-objects/), [PartyKit: How it works](https://docs.partykit.io/how-partykit-works/).
- Fowler: [MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html), [MicroservicePremium](https://martinfowler.com/bliki/MicroservicePremium.html). [Shopify: Deconstructing the Monolith](https://shopify.engineering/deconstructing-monolith-designing-software-maximizes-developer-productivity).

**Rejected or deprioritized**
- davidreis.me "What happens when you make a move in lichess.org" and vectree.io "Lichess explained": secondary sources, replaced by the Lichess blog and the lila-ws README.
- `docs.colyseus.io/deployment/scalability` and the BGA wiki `Main_game_logic:_Game.php` / `…yourgamename.game.php`: 404, moved. I used `docs.colyseus.io/scalability` and the doc.studio pages instead.
- `doc.studio.boardgamearena.com/` root, BGA wiki `Studio`, and the boardgame.io GitHub releases page: extraction was incomplete or the pages had no relevant claims.
- Colyseus Cloud, Heroic Cloud and Cloudflare pricing, and Nakama's built-in social/chat features: not checked. They don't decide the choice at this stage.

## Method note

Every page was read through the fetch tool's "answer" extraction mode, which quotes pages through a summarizer. RTT's `architecture.md` was also read raw. Quotes are faithful to the extracted text but were not character-checked against every raw page. I did not read the `api/src` gateway code. The Prisma schema has no models yet, so the data model above is a proposal, not a description of the current code.
