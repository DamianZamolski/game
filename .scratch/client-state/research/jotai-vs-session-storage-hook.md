As of 2026-12-31

# Research: Jotai vs a homemade `useSessionStorage` hook

## Question

For `web/` (Next.js 16.5.3 with `cacheComponents: true`, React 19.3.1, socket.io-client), how does a client state library like Jotai compare with a homemade `useSessionStorage(key, initial)` hook that calls both `useState` and `sessionStorage.setItem`?

**Short answer.** They solve different problems.
- **Jotai shares state** between components and limits re-renders. Persistence is an optional add-on (`atomWithStorage`).
- **sessionStorage persists a string** for one tab across reloads. It does not re-render anything or notify other components on the page.
- **The hook as described** works for one component per key, if it renders only in the browser. Two components on one key each get their own copy, and the copies drift apart.
- **For this project, add neither now.** Use `useState` in the match shell and pass it down. The last section gives the trigger for each next step.

Evidence labels: **[direct]** means the source says or shows it. **[interp]** means my reading of the source. **[inference]** means my own reasoning. **[unverified]** means I could not confirm it from a primary source. **[measured]** means I ran it (section 8).

---

## 1. Jotai today

- **Version.** 3.1.1, MIT, ESM, 113,015 B unpacked. Peers are `react >=18` and `@types/react >=18`, both optional. [direct] [npm](https://registry.npmjs.org/jotai/latest)
- **Maintenance.** Active: v3.0.0 on 8 Sep, v3.1.0 on 1 Dec, v3.1.1 on 22 Dec 2026. [direct] [releases](https://github.com/pmndrs/jotai/releases) The only open issue is a "help wanted" pointer to Discussions. [direct] [issues](https://github.com/pmndrs/jotai/issues) Bugs are reported in Discussions too, so that does not mean no bugs. [inference]
- **Use 3.1.0 or later here.** In 3.0.x, a component inside a hidden `<Activity>` "can show an old value" when shown again. [direct] [#3401](https://github.com/pmndrs/jotai/discussions/3401) Fixed in 3.1.0. [direct] [#3403](https://github.com/pmndrs/jotai/pull/3403) Next.js hides routes with `<Activity>` in this project (section 6).
- **Model.** "Atom configs don't hold values. Atom values reside in separate stores." [direct] [Provider](https://github.com/pmndrs/jotai/blob/main/docs/core/provider.mdx)
  - Derived atoms are read-only, write-only (`null` as first argument by convention) or read-write. An atom created during render needs `useMemo` or `useRef`, or it "can cause infinite loop". [direct] [atom](https://github.com/pmndrs/jotai/blob/main/docs/core/atom.mdx)
  - Async atoms use `Suspense`. `unwrap` gives a synchronous fallback instead. [direct] [async](https://github.com/pmndrs/jotai/blob/main/docs/guides/async.mdx)
- **`atomFamily` moved** to the `jotai-family` package in v3. [direct] [migration](https://github.com/pmndrs/jotai/blob/main/docs/guides/migrating-to-v3.mdx) "Unless you explicitly remove unused params, this leads to memory leaks." [direct] [family](https://github.com/pmndrs/jotai/blob/main/docs/utilities/family.mdx)
- **Provider and SSR.** Without a `Provider`, atoms use one global store. On a server it "is shared between multiple requests, which can lead to bugs and security risks". The docs say to put a `Provider` at the root of the app or subtree. [direct] [Next.js guide](https://github.com/pmndrs/jotai/blob/main/docs/guides/nextjs.mdx)

## 2. `atomWithStorage`, read in source

[direct] from [`atomWithStorage.ts`](https://github.com/pmndrs/jotai/blob/main/src/vanilla/utils/atomWithStorage.ts) unless marked.

| Case | What the code does |
|---|---|
| First read | Starts at `initialValue`. `onMount` then reads storage and sets the atom |
| `getOnInit: true` | Reads storage when the atom is **created**, so a module-level atom reads on the server too [interp] |
| Missing key, invalid JSON | Returns `initialValue`, with no warning |
| `setItem` throws | The atom is set first and `setItem` has no `try`. The UI updates, nothing is saved, and the error reaches the caller [interp] |
| Access throws `SecurityError` | Only the default `localStorage` getter has a `try/catch`. A custom `() => sessionStorage` getter is unprotected on reads and writes |
| `RESET` | Sets `initialValue` and calls `removeItem` |
| `subscribe` | Listens to `storage`, checking `e.storageArea === getStringStorage() && e.key === key` |

- **The `storage` event does almost nothing for sessionStorage.** It reaches "embedded iframes, if any, in the same tab, and not other tabs". [direct] [MDN storage event][mdn-event] Components on one page sync because they share the atom. [interp]
- **Hydration.** The server renders `initialValue`, so the docs warn of "a mismatch" when the stored value differs. They suggest rendering that content only on the client; alternatives "flicker". [direct] [storage docs][jotai-storage] With `getOnInit` unset, the first client render also uses `initialValue`, so there is a flicker but no hydration error. [measured]
- **Validation.** "`JSON.parse` is not type safe." `unstable_withStorageValidator(guard)` falls back to `initialValue`. [direct] [storage docs][jotai-storage] It wraps `getItem` only, so values from the `storage` event skip the check. [interp]

## 3. The homemade `useState` + `setItem` hook: pitfalls

1. **Same key, no sync.** "Custom Hooks let you share *stateful logic* but not *state itself.*" [direct] [React](https://react.dev/learn/reusing-logic-with-custom-hooks) The `storage` event "is *not* fired on the window that made the change". [direct] [MDN][mdn-event]
2. **Reading storage in the `useState` initializer breaks hydration.** Client Components are also prerendered on the server. [direct] [Next][next-scc] React lists `typeof window` checks and browser-only APIs in rendering logic as common causes of hydration errors. [direct] [hydrateRoot](https://react.dev/reference/react-dom/client/hydrateRoot)
3. **Reading in `useEffect`** avoids the error "but can introduce a visible flash and adds a render". [direct] [Next][next-flash]
4. **`setItem` inside a state updater** is a side effect. Updaters "must be pure", and Strict Mode calls them twice in development. [direct] [useState][react-usestate] Write in the event handler, and compute functional updates from storage, not from the rendered value, or two calls in one event lose the first. [inference]
5. **`setItem` can throw** `QuotaExceededError`, and accessing `sessionStorage` can throw `SecurityError`. [direct] [HTML spec](https://html.spec.whatwg.org/multipage/webstorage.html)
6. **JSON loses types.** `Map` and `Set` become `{}`, a `Date` becomes a string, `undefined` is dropped from objects, and `JSON.stringify(undefined)` returns `undefined`. [direct] [MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/stringify)
7. **A changed key keeps the old value**, because the `useState` argument "is ignored after the initial render". [direct] [useState][react-usestate] With `draft:${matchId}`, match B would show match A's draft. [inference]
8. **`typeof sessionStorage` is a bad server check.** Since Node 25 the server has its own `sessionStorage`, "stored in memory" for the running process. [direct] [Node globals](https://nodejs.org/docs/latest-v26.x/api/globals.html) A write during server rendering would be shared between users. [inference] `web/Dockerfile` uses `node:lts-alpine`, and Node 26 became LTS on 2026-10-28. [direct] [schedule](https://github.com/nodejs/Release/blob/main/schedule.json) Check `typeof window` instead.

**Two correct versions:**
- **One component per key.** React 19.3's `use(browser())` skips server rendering up to the nearest `<Suspense>`. React's own example then reads storage in a `useState` initializer and writes it in the change handler. [direct] [React: browser][react-browser] In this setup the homemade idea is fine.
- **Several components per key.** Use [`useSyncExternalStore`](https://react.dev/reference/react/useSyncExternalStore). [direct] for its rules:
  - While the store is unchanged, `getSnapshot` "must return the same value". So return the raw string, not a freshly parsed object. [interp]
  - `getServerSnapshot` runs on the server and during hydration, and must match on both.
  - A store change during a Transition makes React redo that update as blocking.

## 4. sessionStorage semantics

- **Lifetime.** Partitioned "by both origin and browser tabs". It "survives over page reloads and restores", and closing the tab clears it. [direct] [MDN][mdn-session]
- **Copying.** A page with an `opener` starts with a copy of the opener's data. [direct] [MDN][mdn-session] `target="_blank"` implies `noopener`, so those links do not copy. [direct] [MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/noopener) That "Duplicate tab" copies it is [unverified].
- **Limits.** 5 MiB. [direct] [Storage Standard](https://storage.spec.whatwg.org/) Calls are synchronous and block other JavaScript. [direct] [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API)
- **Security.** OWASP says not to keep session identifiers in localStorage, "as the data is always accessible by JavaScript". [direct] [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html) The same applies to sessionStorage. [inference]

## 5. Alternatives

Sizes are npm `unpackedSize`; section 8 has bundle sizes. Rows are [direct] from the linked pages.

| Option | Version, unpacked | Model | Provider? | Persistence |
|---|---|---|---|---|
| Jotai | 3.1.1, 113,015 B | Atoms | Optional; advised for SSR | `atomWithStorage` |
| Zustand | [5.1.1](https://registry.npmjs.org/zustand/latest), 112,261 B | One store, selectors | Optional; [per-request store](https://zustand.docs.pmnd.rs/learn/guides/nextjs) recommended for Next | [`persist`][zustand-persist] |
| React Context | built in | Value passed down the tree | Yes | None |
| Redux Toolkit | [2.17.0](https://registry.npmjs.org/@reduxjs/toolkit/latest), 7,371,085 B, plus [react-redux 9.3.3](https://registry.npmjs.org/react-redux/latest), 907,724 B | One store, reducers | [Yes](https://react-redux.js.org/api/provider), [one store per request](https://redux-toolkit.js.org/usage/nextjs) | [redux-persist](https://redux-toolkit.js.org/rtk-query/usage/persistence-and-rehydration) |
| Valtio | [2.3.2](https://registry.npmjs.org/valtio/2.3.2), 101,282 B | Mutable proxy | None in the [README](https://github.com/pmndrs/valtio) | [Manual `subscribe`](https://github.com/pmndrs/valtio/blob/main/docs/how-tos/how-to-persist-states.mdx) |

- **Zustand `persist`** has the same hydration problem. The fix is `skipHydration` plus `rehydrate()` after mount. [direct] [persist][zustand-persist]
- **Context** re-renders every component that reads it when its value changes, and `memo` does not prevent that. [direct] [useContext](https://react.dev/reference/react/useContext) Jotai "was born to solve" this. [direct] [comparison](https://github.com/pmndrs/jotai/blob/main/docs/basics/comparison.mdx)
- **Valtio trap:** npm's `latest` tag is `3.0.0-alpha.0`, so a plain install gets the alpha. [direct] [dist-tags](https://registry.npmjs.org/-/package/valtio/dist-tags)

**Ready-made hooks** ([direct] from source):

| Hook | Same-page sync | SSR |
|---|---|---|
| [usehooks-ts](https://github.com/juliencrn/usehooks-ts/blob/master/packages/usehooks-ts/src/useSessionStorage/useSessionStorage.ts) 3.1.1 | Yes, custom `session-storage` event | Reads in the `useState` initializer unless you pass `initializeWithValue: false` |
| [@uidotdev/usehooks](https://github.com/uidotdev/usehooks/blob/main/index.js) 2.4.1 | Yes, `useSyncExternalStore` + synthetic `storage` event | `getServerSnapshot` throws "useSessionStorage is a client-only hook" |

In usehooks-ts a failed `setItem` also skips the state update, so the UI does not change and the caller gets no error. [measured]

## 6. Next.js 16.5.3 specifics (local docs)

- **`useState` already survives navigation.** Next hides the old route with `<Activity>` and "preserves up to 3 routes", including form drafts and open panels. A full reload clears it. [direct] [preserving UI state][next-preserve] That reload gap is what sessionStorage covers. [interp]
- **Effects are cleaned up while a route is hidden** and recreated when it is visible again. [direct] [cacheComponents](../../../web/node_modules/next/dist/docs/app/api-reference/config/next-config-js/cacheComponents.md) A socket listener in the match page misses pushes while hidden, so it must request the current view each time its effect runs. [inference]
- **Layouts** "preserve state, remain interactive, and do not rerender". [direct] [layouts](../../../web/node_modules/next/dist/docs/app/getting-started/layouts-and-pages.md) Render providers "as deep as possible". [direct] [Next][next-scc]
- **Browser-only values.** Use `use(browser())` in `<Suspense>`, or `next/dynamic` with `ssr: false` if a module touches `window` on import. [direct] [SPA guide](../../../web/node_modules/next/dist/docs/app/guides/single-page-applications.md)
- **Stores per request.** I found no rule in the local pages I read. Jotai, Zustand and Redux each state it in their own docs.

## 7. What goes where in this client

Placement is [inference] except where marked.

| State | Where | Why |
|---|---|---|
| Match view + `legalActions` | `useState` in the match shell, set by the socket listener | The server owns it and resends it on reconnect (`service-split.md`), so a persisted copy only goes stale. Socket.IO's guide also keeps state in the parent [direct] [Socket.IO](https://socket.io/how-to/use-with-react) |
| Selected piece, open panel | `useState` in the nearest common parent | Should reset on reload |
| Board zoom | `localStorage` | Already chosen in `board-rendering.md`. A preference, not per-tab data |
| Drafts | `useState`; add sessionStorage only if losing them on reload hurts | Navigation already keeps them |
| Seat token | `HttpOnly` cookie set by the api | It "Forbids JavaScript from accessing the cookie" [direct] [MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie). sessionStorage is lost on tab close and readable by any script |
| Match id, tab, filter | URL | Shareable, and survives reload |

One trade-off: all tabs share a cookie, so one browser cannot hold two seats. With sessionStorage it can, which helps local testing.

## Recommendation

1. **Now: no library, no hook.** `web/` has one template page. Start with `useState` in the match shell.
2. **One component must survive a reload:** copy React's `use(browser())` example.
3. **Several components share a persisted key:** use (a) below.
4. **Add Jotai when you observe either of these** (my thresholds [inference]):
   - React's profiler shows a UI-only change, such as selection, re-rendering the whole piece list, and moving the state down or splitting the context did not fix it.
   - You are about to add a third context for client-only state in the match shell.

"It must survive a reload" is not a reason to add Jotai. If you add it, put a `Provider` in the match layout.

### (a) `useSessionStorage` on `useSyncExternalStore`

```tsx
"use client";

import { useMemo, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function parse<T>(raw: string | null, fallback: T): T {
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function useSessionStorage<T>(key: string, fallback: T) {
  const raw = useSyncExternalStore(
    subscribe,
    () => sessionStorage.getItem(key),
    () => null,
  );
  const value = useMemo(() => parse(raw, fallback), [raw, fallback]);

  const setValue = (next: T | ((previous: T) => T)) => {
    const resolved =
      next instanceof Function ? next(parse(sessionStorage.getItem(key), fallback)) : next;
    sessionStorage.setItem(key, JSON.stringify(resolved));
    for (const listener of listeners) listener();
  };

  return [value, setValue] as const;
}
```

- Define an object or array `fallback` outside the component. An inline one gets a new identity on every render.
- The server and hydration render show `fallback`, then the stored value replaces it. To avoid that, call `use(browser())` in the component and wrap it in `<Suspense>`.
- Full storage throws from `setValue` and the UI keeps the old value. Blocked storage throws during render. [measured for full storage]
- `as T` is unchecked. After a deploy that changes the shape, an open tab can still hold the old one: put a version in the key.

### (b) Jotai equivalent

```tsx
"use client";

import { useAtom } from "jotai";
import { atomWithStorage, createJSONStorage } from "jotai/utils";

const draftAtom = atomWithStorage(
  "room-name-draft",
  "",
  createJSONStorage<string>(() => sessionStorage),
);

export const useRoomNameDraft = () => useAtom(draftAtom);
```

- Leave `getOnInit` unset. With it, the first client render differs from the server HTML and hydration fails. [measured]
- Full storage throws from the setter here too, but the UI shows the new value. [measured]
- A key per match needs `jotai-family` or a memoized atom. In (a) it is just another string. [interp]
- To check the stored shape, wrap the storage in `unstable_withStorageValidator(guard)`.

Both samples type-check with the options in `tsconfig.base.json`. [measured]

## 8. Measurements

Run on 2026-12-31 in a throwaway project: React 19.3.1, jotai 3.1.1, usehooks-ts 3.1.1, zustand 5.1.1, jsdom, Node 26.15. This is not a real browser and not a Next.js build.

"Homemade" reads storage in the `useState` initializer behind a `typeof window` check, and its setter calls `setState` and `setItem`.

| Test | Homemade | usehooks-ts (defaults) | Sample (a) | `atomWithStorage` |
|---|---|---|---|---|
| Two components on one key, click the first | **`1/0`, out of sync** | `1/1` | `1/1` | `1/1` |
| `set(n => n + 1)` twice in one click, from 1 | **2** | 3 | 3 | 3 |
| Hydrate with a stored value | **Hydration error** | **Hydration error** | OK, shows the fallback first | OK, shows the initial value first |
| Invalid JSON in storage | **Crashes** | Initial value | Fallback | Initial value |
| `key` changes between renders | **Keeps the old value** | New value | New value | New value |
| `setItem` over quota | Shows the new value, throws | Shows the old value, no error thrown | Shows the old value, throws | Shows the new value, throws |

- **Homemade + `use(browser())` in `<Suspense>`:** the server HTML holds the Suspense fallback, then the component renders once with the stored value. No hydration error.
- **Two components reading different fields of one stored object, one field changes:** sample (a) re-renders both. Jotai with one derived atom per field re-renders only the affected one.

| Import (minified, React excluded, esbuild) | Minified | gzip |
|---|---|---|
| Sample (a) | 469 B | 299 B |
| zustand `create` | 598 B | 392 B |
| zustand `create` + `persist` | 2,707 B | 1,379 B |
| jotai `atom` + `useAtom` | 7,664 B | 3,315 B |
| jotai + `atomWithStorage` | 8,789 B | 3,786 B |

## Contradictions

- **Server guard.** Jotai's docs return `undefined` from the storage getter on the server, but the typed overloads of `createJSONStorage` do not allow that, so I expect a strict TypeScript error. [interp] Sample (b) omits the guard: creation is wrapped in `try/catch`, and reads happen on mount.
- **Global store with SSR.** Jotai says to use a `Provider`. Zustand says a module-level store is safe "as long as nothing writes to it on the server". The risk in both is server-side writes. [interp]

## Not verified

- Any of section 8 in a real browser or inside this Next.js app.
- Whether "Duplicate tab" copies sessionStorage. The MDN and spec pages I read cover only the `opener` case.
- That `node:lts-alpine` currently resolves to Node 26.
- Whether a cookie fits the api's websocket handshake. I did not read `api/src`.

## Sources

All sources are linked inline: project source and docs, the npm registry, react.dev, HTML and Storage specs, MDN, Node.js, Socket.IO, OWASP, and the Next.js docs in `web/node_modules/next/dist/docs/`.

**Method note.** I read GitHub files on `main` or `master`, not at the released tag. Long pages were read as excerpts, not in full. I confirmed that the installed `react-dom` 19.3.1 exports `browser`.

[jotai-storage]: https://github.com/pmndrs/jotai/blob/main/docs/utilities/storage.mdx
[mdn-event]: https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event
[mdn-session]: https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage
[next-flash]: ../../../web/node_modules/next/dist/docs/app/guides/preventing-flash-before-hydration.md
[next-preserve]: ../../../web/node_modules/next/dist/docs/app/guides/preserving-ui-state.md
[next-scc]: ../../../web/node_modules/next/dist/docs/app/getting-started/server-and-client-components.md
[react-browser]: https://react.dev/reference/react-dom/browser
[react-usestate]: https://react.dev/reference/react/useState
[zustand-persist]: https://zustand.docs.pmnd.rs/reference/middlewares/persist
