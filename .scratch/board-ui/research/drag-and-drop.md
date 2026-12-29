As of 2026-12-29

# Research: Drag-and-drop for our board-game client (Next.js 16.5.3 + React 19.3.1)

## Question

What is the best way to add drag-and-drop to `web/`? The board is a plain-DOM `div` scaled with `transform: scale()`. Pieces are a flat keyed list positioned with `translate`, and the hand row sits outside the scaled board. Moves are FLIP-animated, and input is click-to-select over server-sent `legalActions` (see `board-rendering.md`). The server is authoritative: the client emits an action, and the server validates it and broadcasts a snapshot.

**Short answer:** do not add a DnD library. Add drag as a second gesture for the same select-then-target action that two clicks already send, using a small hand-rolled Pointer Events hook.
- **Gesture.** `pointerdown` on a piece or card that has legal actions, then a move of more than about 6 px, starts a drag.
- **Ghost.** A fixed-position copy in a portal follows the pointer.
- **Hit test.** `document.elementsFromPoint` finds the `[data-drop]` zone under the pointer. The browser does this hit test in viewport coordinates, so the board's `scale()` needs no correction.
- **Legal targets.** Only targets listed in `legalActions` for that source light up and accept the drop.
- **Drop.** The drop emits the same socket action as a click. On a rejection or timeout, the ghost animates back to its origin.

This is the shape lichess's chessground uses. BGA's docs also now say to use native browser APIs, and they name Pointer Events as the option that works on mobile. Keep click-to-select as the keyboard and single-pointer path, which WCAG 2.2 SC 2.5.7 requires anyway.

Pushback: if no current game needs drag, build none yet. Click-to-select already covers mouse, touch and keyboard.

Evidence labels: **[direct]** means the source says or shows it. **[interp]** means my reading of the source. **[inference]** means my own reasoning. **[unverified]** means I could not confirm it from a primary source.

---

## Options

### @dnd-kit legacy (`@dnd-kit/core` 6.x)

- **Release status.** Latest is 6.3.1, published 2024-12-05, and the registry `modified` date is the same day. MIT licence, peer `react >=16.8.0`. [direct] [npm @dnd-kit/core](https://registry.npmjs.org/@dnd-kit/core)
- **Officially legacy.** The legacy install page says: "There's a new version of **@dnd-kit** available. We recommend you use the latest version instead." [direct] [legacy/introduction/installation.mdx](https://github.com/clauderic/dnd-kit/blob/main/apps/docs/docs/legacy/introduction/installation.mdx). The repo README's package table no longer lists `@dnd-kit/core`. [direct] [dnd-kit README](https://github.com/clauderic/dnd-kit)
- **Old issues are closed without fixes.** Issue #1852 (legacy, scaled parent) was closed on 2026-02-16 with no linked PR. The maintainer wrote: "This issue was opened against a previous version of dnd-kit. The library has since undergone a major rewrite. … If this issue is still relevant to the latest version, please open a new issue." [direct, via extraction] [#1852](https://github.com/clauderic/dnd-kit/issues/1852). My reading is that legacy will get no more fixes. [interp]
- **Scaled containers.** Issues #1225 ("parent div has a css transform (scale)"), #638 (zoomed react-flow) and #1852 report drag offsets that are wrong inside scaled ancestors. All are closed. [interp, from issue titles and states] [#1225](https://github.com/clauderic/dnd-kit/issues/1225), [#638](https://github.com/clauderic/dnd-kit/issues/638)
- **Next.js App Router hydration.** There is a hydration mismatch on `aria-describedby` (`DndDescribedBy-0` on the server, `-1` on the client), reported on Next.js 16.2.1. The suggested fix is `<DndContext id={useId()}>`. [interp; community reply, not a maintainer] [Discussion #2036](https://github.com/clauderic/dnd-kit/discussions/2036)
- **Touch.**
  - The legacy pointer sensor docs say: "there is no way to prevent the default behaviour of the browser on touch devices when interacting with a draggable element from the pointer event listeners. Using `touch-action: none;` is the only way to reliably prevent scrolling for pointer events."
  - Its distance and delay activation constraints "are mutually exclusive".

  [direct] [legacy sensors/pointer.mdx](https://github.com/clauderic/dnd-kit/blob/main/apps/docs/docs/legacy/api-documentation/sensors/pointer.mdx)
- **Size.** The unpacked npm size is 1,066,148 B. [direct, npm]. Minified and gzipped size: [unverified].

### @dnd-kit new (`@dnd-kit/react` + `@dnd-kit/dom` 0.5.x)

- **Release status.**
  - `latest` is 0.5.4, published 2026-12-12. `beta` is 0.6.0-beta-20261218234155, published 2026-12-18.
  - The first publish was on 2024-06-03, and 0.1.0 came out on 2025-04-17.
  - MIT licence, peer `react ^18.0.0 || ^19.0.0`, and devDependencies include `react ^19.0.0`.

  [direct] [npm @dnd-kit/react](https://registry.npmjs.org/@dnd-kit/react), [latest manifest](https://registry.npmjs.org/@dnd-kit/react/latest)
  - It is still 0.x, so semver allows breaking changes in minor versions. [inference]
- **Actively maintained, and touch is still being fixed.** The changelog has patch releases 0.5.1 to 0.5.4 between October and December 2026. For example, 0.5.2 says: "The pointer sensor now only follows the pointer that started the drag operation. Moving, releasing or canceling another pointer, such as a second finger on a touch screen, no longer moves, drops or cancels the drag". [direct] [changelog.mdx](https://github.com/clauderic/dnd-kit/blob/main/apps/docs/docs/changelog.mdx)
- **Next.js.** `@dnd-kit/react@0.5.4/index.js` starts with `import {…} from 'react'` and has no `'use client'` directive. [direct] [jsDelivr index.js](https://cdn.jsdelivr.net/npm/@dnd-kit/react@0.5.4/index.js). So it must be imported from our own `'use client'` module. Next documents that directive as the client "entry point" for "state management, event handling, and access to browser APIs". [direct] [Next use client](https://nextjs.org/docs/app/api-reference/directives/use-client)
- **Features that fit board games** (all [direct]):
  - `useDroppable({accept})` takes "a predicate that receives the draggable and returns `true` to accept it". [use-droppable.mdx](https://github.com/clauderic/dnd-kit/blob/main/apps/docs/docs/react/hooks/use-droppable.mdx). The 0.5.4 typings confirm `accept?: Type | Type[] | ((source: Draggable) => boolean)`. [abstract index.d.ts](https://cdn.jsdelivr.net/npm/@dnd-kit/abstract@0.5.4/index.d.ts)
  - Pointer sensor defaults: "Mouse on handle: Immediate activation; Touch: 250ms delay with 5px tolerance". Constraints can be composed. [pointer-sensor.mdx](https://github.com/clauderic/dnd-kit/blob/main/apps/docs/docs/extend/sensors/pointer-sensor.mdx)
  - The Accessibility plugin "announces drag events via a live region", and the announcements can be customised. [accessibility.mdx](https://github.com/clauderic/dnd-kit/blob/main/apps/docs/docs/extend/plugins/accessibility.mdx)
  - `DragOverlay` renders a custom preview. [drag-overlay.mdx](https://github.com/clauderic/dnd-kit/blob/main/apps/docs/docs/react/components/drag-overlay.mdx). Its default drop animation is 250 ms ease. [react index.d.ts](https://cdn.jsdelivr.net/npm/@dnd-kit/react@0.5.4/index.d.ts)
  - The Feedback plugin "promotes dragged elements to the browser's top layer using the Popover API" and runs a drop animation. [feedback.mdx](https://github.com/clauderic/dnd-kit/blob/main/apps/docs/docs/extend/plugins/feedback.mdx)
  - Built-in modifiers: axis restriction, `SnapModifier` (grid), and `RestrictToWindow`/element. I saw no scale modifier. [modifiers.mdx](https://github.com/clauderic/dnd-kit/blob/main/apps/docs/docs/extend/modifiers.mdx)
- **Scaled ancestors are an open problem.**
  - Issue #2041 (against `@dnd-kit/react` 0.4.0), "Sortable animations jump inside scaled parent container", is **open**.
  - Its fix, PR #2184 "fix(dom): keep sortable animations stable inside scaled ancestors" (created 2026-11-09), was **open and unmerged** when I fetched it. The PR explains: "When an ancestor is scaled … the item starts its animation `scale` times too far away".

  [direct, via extraction] [#2041](https://github.com/clauderic/dnd-kit/issues/2041), [PR #2184](https://github.com/clauderic/dnd-kit/pull/2184)
  - In the Feedback plugin, scale is read through `getFrameTransform`. That function walks `getFrameElement` up to `window.frameElement`, which means iframes, not ancestor CSS transforms. [direct] [getFrameTransform.ts](https://github.com/clauderic/dnd-kit/blob/main/packages/dom/src/utilities/frame/getFrameTransform.ts); [interp] for Feedback.ts, read via extraction.
  - Whether a plain (non-sortable) draggable inside `scale()` renders correctly in 0.5.4 is [unverified].
- **Size.** Unpacked sizes are `@dnd-kit/react` 244,958 B and `@dnd-kit/dom` 1,272,116 B, plus `abstract`, `state`, `geometry` and `collision`. [direct, npm]. Minified and gzipped: [unverified].

### Pragmatic drag and drop (`@atlaskit/pragmatic-drag-and-drop`)

- **Release status.**
  - Latest is 4.0.2, published 2026-12-20. Earlier majors: 4.0.0 on 2026-09-24, 3.0.0 on 2026-08-14, 2.0.0 on 2026-06-16 and 1.0.0 on 2024-02-23.
  - Apache-2.0 licence.
  - It has **no** `peerDependencies`. Its dependencies are `raf-schd`, `@babel/runtime` and `bind-event-listener`.

  [direct] [npm](https://registry.npmjs.org/@atlaskit/pragmatic-drag-and-drop), [latest manifest](https://registry.npmjs.org/@atlaskit/pragmatic-drag-and-drop/latest)
  - It works with React 19 by being called from effects or ref callbacks. [inference]
- **Import-path churn.**
  - 3.0.0 added new export paths and kept the old ones "as deprecated compatibility shims".
  - 4.0.0 says: "Remove deprecated Volt re-export shims". A 4.0.0 patch then says: "Restore legacy source entry points".

  [direct] [core CHANGELOG](https://github.com/atlassian/pragmatic-drag-and-drop/blob/main/packages/core/CHANGELOG.md)
  - Both `element/adapter` and `adapter/element-adapter` resolve in 4.0.2. [direct] [jsDelivr](https://cdn.jsdelivr.net/npm/@atlaskit/pragmatic-drag-and-drop@4.0.2/element/adapter/package.json)
- **Built on native HTML5 DnD.**
  - `draggable()` calls `addAttribute(args.element, { attribute: 'draggable', value: 'true' })` and listens to `dragstart` on `document`.
  - Source comments: "Must set any media type for `iOS15` to work" and "For Android devices, a drag operation will not start unless "text/plain" or "text/uri-list" data exists in the native data store".

  [direct, via extraction] [element-adapter.ts](https://github.com/atlassian/pragmatic-drag-and-drop/blob/main/packages/core/src/adapter/element-adapter.ts)
- **Claims.** "~`4.7kB` core". "Works everywhere: Full feature support in Firefox, Safari, and Chrome, iOS and Android". The core is "unopinionated about visual language or accessibility". [direct] [README](https://github.com/atlassian/pragmatic-drag-and-drop), [about](https://atlassian.design/components/pragmatic-drag-and-drop/about)
- **Touch in practice.** Users report that a drag starts with press-and-hold and that "the press + hold time frame is too long". There is no maintainer reply. [direct; user reports] [Discussion #93](https://github.com/atlassian/pragmatic-drag-and-drop/discussions/93)
- **Native preview limits.**
  - The browser adds "approximately `opacity:0.8`" and "A small drop shadow". On Windows, previews wider or taller than 280px have their "opacity … significantly lowered".
  - The cursor is "**exclusively** controlled by the `dropEffect`".

  [direct] [web platform design constraints](https://atlassian.design/components/pragmatic-drag-and-drop/web-platform-design-constraints/)
- **Drop targets.** `canDrop` receives `{ input, source, element }`, which suits legal-target filtering. [direct] [element adapter](https://atlassian.design/components/pragmatic-drag-and-drop/core-package/adapters/element/about)
- **Scaled board.**
  - The browser does the hit testing for `dragenter`/`dragover`, so `scale()` is handled natively. [inference]
  - The native drag image of an element inside `scale()` is [unverified]. The HTML spec leaves the drag bitmap "exact mechanism … not currently specified". [direct] [WHATWG DnD](https://html.spec.whatwg.org/multipage/dnd.html)

### react-dnd

- **Release status.** Latest is 16.0.1, published 2022-04-19, and the registry was last `modified` on 2022-06-25. MIT licence, peer `react >= 16.14`, and its devDependencies pin React 18. [direct] [npm react-dnd](https://registry.npmjs.org/react-dnd). The newest commit on `main` is dated 2025-07-06. [interp, via extraction] [commits](https://github.com/react-dnd/react-dnd/commits/main)
- **Backends.** The docs list separate HTML5, Touch and Test backends. [direct, navigation only, because the site is JS-rendered] [react-dnd docs](https://react-dnd.github.io/react-dnd/docs/backends/touch)
- **Assessment.** There has been no release in more than 4.5 years, and React 19 was never in its test matrix. [interp]

### @hello-pangea/dnd (fork of react-beautiful-dnd)

- **Release status.** Latest is 18.0.1, published 2025-02-09. Apache-2.0 licence, peer `react ^18.0.0 || ^19.0.0`. It depends on `redux` and `react-redux`. Unpacked size is 1,263,171 B. [direct] [npm](https://registry.npmjs.org/@hello-pangea/dnd)
- **Lists only.** The README says it is "Beautiful and accessible drag and drop for lists", and "a higher level abstraction specifically built for lists … grid layouts are not supported (yet)". It also claims SSR support, touch and screen-reader support. [direct] [README](https://github.com/hello-pangea/dnd)
- **Breaks under transforms.** "if you have a `transform: *` on one of the parents of a `<Draggable />` then the positioning logic will be incorrect while dragging". The fix it offers is a portal or clone. [direct] [reparenting.md](https://github.com/hello-pangea/dnd/blob/main/docs/guides/reparenting.md)
- **Assessment.** It is the wrong shape for drops onto arbitrarily positioned board zones. [interp]

### Native HTML5 Drag and Drop API

- **Touch is not defined by the spec.** "This specification does not define exactly what a *drag-and-drop operation* actually is." The spec's example is `mousedown` followed by `mousemove`, and it does not mention touch. [direct] [WHATWG DnD](https://html.spec.whatwg.org/multipage/dnd.html)
- **Data is hidden during the drag.** `dragenter` and `dragover` run in protected mode: "the data itself is unavailable". [direct, same]. So the legal-target check must come from app state, not `dataTransfer`. [inference]
- **No keyboard support built in.** "users would probably have to explicitly indicate their intention to perform a drag-and-drop operation". [direct, same]
- **Browser compatibility data.** MDN's compat data marks `draggable` as supported on Safari iOS 4.2 and Chrome Android 18, with no notes. [direct] [BCD draggable](https://bcd.developer.mozilla.org/bcd/api/v0/current/html.global_attributes.draggable.json). The data does not describe how a drag starts on touch. [interp]
- **BGA's view.** BGA's docs say an HTML DnD example "does not work in mobile browsers, and Chrome currently does not fire most of the events". [direct] [BGA Draggable](https://doc.studio.boardgamearena.com/framework-documentation/front-end/libs/draggable/). This contradicts Pragmatic's claim; see Contradictions.
- **Pointer streams get cancelled.** A native drag start suppresses the pointer stream. The Pointer Events spec lists drag initiation as a `pointercancel` scenario "for the pointer that caused the drag operation". [direct] [W3C Pointer Events](https://www.w3.org/TR/pointerevents/)

### Hand-rolled Pointer Events (`setPointerCapture`)

- **Capture.** After `setPointerCapture`, "the capturing target will substitute the normal hit testing result as if the pointer is always over the capturing target". Touch "SHOULD behave exactly as if `setPointerCapture` was called on the target element just before … any `pointerdown` listeners". [direct] [W3C Pointer Events](https://www.w3.org/TR/pointerevents/). So `pointermove` keeps hitting the source, and the drop zone must be found with `elementsFromPoint`. [inference]
- **Panning cancels the gesture.** `pointercancel` fires when "The pointer is subsequently used by the user agent to manipulate the page viewport (e.g. panning or zooming)". [direct, same]
- **The `touch-action: none` fix.** MDN: "The most common usage is to disable all gestures on an element … that provides its own dragging and zooming behavior – such as a map or game surface." It also warns that it "may inhibit operating a browser's zooming capabilities". [direct] [MDN touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action)
- **Hit testing.** `elementFromPoint` "returns the topmost `Element` at the specified coordinates (relative to the viewport)", and "Elements with `pointer-events` set to `none` will be ignored". [direct] [MDN elementFromPoint](https://developer.mozilla.org/en-US/docs/Web/API/Document/elementFromPoint). `elementsFromPoint` returns "An array of `Element` objects, ordered from the topmost to the bottommost box". [direct] [MDN elementsFromPoint](https://developer.mozilla.org/en-US/docs/Web/API/Document/elementsFromPoint)
- **BGA recommends this route.** "Draggable was created a long time ago, before HTML5 supported drag and drop. It is probably best to use native browser APIs now." It points to a Pointer Events example "(also works on mobile)", used by the game Century. [direct] [BGA Draggable](https://doc.studio.boardgamearena.com/framework-documentation/front-end/libs/draggable/)
- **Cost.** We own the edge cases: multi-touch, auto-scroll and drop animation. [inference]. Accessibility is mostly already covered, because the click-to-select path stays.

## Touch and mobile summary

- **Pointer-based drag.** Put `touch-action: none` on the drag sources only (pieces and cards). Otherwise the browser pans and fires `pointercancel`. [direct: W3C, MDN, legacy dnd-kit docs]. The board background keeps native pan and scroll, which is RTT's scroll model. [inference]
- **Distance or long press.** With `touch-action: none` on a piece, a distance threshold is enough, and no long-press delay is needed. The cost is that a swipe starting on a piece no longer scrolls the board. [inference]. Libraries default to a delay on touch (dnd-kit: 250 ms with 5 px tolerance [direct]) so that items inside scrollable lists keep scrolling.
- **Native HTML5 DnD on touch.** The drag starts with a press-and-hold whose timing the UA picks (user reports in Pragmatic #93 [direct]; the spec is silent [direct]). Whether it works at all on mobile is disputed (see Contradictions).
- **Image dragging.** Avoid `<img>` inside draggable pieces, or set `draggable={false}`. A native image drag would cancel the pointer stream (W3C [direct]). That `<img>` is draggable by default is [unverified] here. Board-rendering already uses `background-image`.

## Board-game needs and how each option meets them

| Need | Hand-rolled pointer | @dnd-kit/react 0.5 | Pragmatic DnD | hello-pangea / react-dnd |
|---|---|---|---|---|
| Inside `transform: scale()` board | Hit test via `elementsFromPoint` in viewport space; the ghost is a portal sized from `getBoundingClientRect()` (already scaled), so no scale math [inference] | Scaled-ancestor bugs open (#2041, PR #2184 unmerged) [direct] | Native hit test [inference]; drag image under scale [unverified] | hello-pangea breaks with transformed parents [direct]; react-dnd [unverified] |
| Custom preview | Any JSX in the portal | `DragOverlay` [direct] | Native bitmap or `setCustomNativeDragPreview`; forced opacity and shadow [direct] | Clone API (hello-pangea) [direct] |
| Snap to drop zones | Zones are buttons at layout coordinates; drop snaps by construction, because the server decides the position | `SnapModifier` is a grid snap [direct] | n/a (native) | List slots only |
| Only legal targets | `legalActions.filter(a => a.source === id)` | `accept` predicate [direct] | `canDrop` [direct] | `isDropDisabled` [unverified] |
| Hand (outside board) onto board | Same code; the portal ghost leaves the hand's overflow | Works across containers [interp] | Works (native) [inference] | Lists only |
| Revert on server reject | `el.animate` ghost back to origin; WAAPI `finished` promise [direct, MDN WAAPI in board-rendering.md] | Drop animation runs to wherever the source sits after render [interp] | You build it | You build it |
| Coexist with click-to-select | Threshold decides click or drag (chessground) [direct] | Distance constraint [direct] | Native drag starts only on movement [inference] | Built-in |
| Keyboard and screen reader | Existing click-to-select plus our own `aria-live` | KeyboardSensor plus live region [direct] | Not in core [direct] | Strong (hello-pangea) [direct] |
| Touch | `touch-action: none` on sources | 250 ms delay default; fixes still landing [direct] | Press-and-hold, disputed [direct] | Touch backend (react-dnd) [direct] |
| New dependency | None | 6 packages, 0.x | 1 package, 3 majors in 2026 | Stale or lists-only |

## Reference platforms

- **Board Game Arena.** The only DnD lib is legacy Dojo `ebg/draggable`, used as `create(...)` with `onStartDragging`, `onDragging` and `onEndDragging(item_id, left, top, bDragged)`. The docs now say "It is probably best to use native browser APIs now". They give a Pointer Events example "(also works on mobile)" and an HTML DnD example that "does not work in mobile browsers". [direct] [BGA libs](https://doc.studio.boardgamearena.com/framework-documentation/front-end/libs/), [BGA Draggable](https://doc.studio.boardgamearena.com/framework-documentation/front-end/libs/draggable/)
- **Rally the Troops.** It has no piece drag-and-drop.
  - `world.md` never mentions drag. Input is `.action()`: "This makes the component clickable and attached to a specific action". [direct] [world.md](https://www.rally-the-troops.com/docs/module/world.md)
  - `client.js` handles only map pan and pinch (touch events), middle-mouse pan, and dragging the chat and notepad windows. It never uses `dragstart`, `draggable`, `pointerdown` or `setPointerCapture`. [direct, via extraction] [client.js](https://www.rally-the-troops.com/common/client.js)
- **boardgame.io.** The v0.33.0 changelog lists "remove UI toolkit". [direct] [CHANGELOG](https://github.com/boardgameio/boardgame.io/blob/main/docs/documentation/CHANGELOG.md). No DnD ships with it; your `board` component renders the props. [interp]
- **chessground (lichess)** (all [direct, via extraction] from [drag.ts](https://github.com/lichess-org/chessground/blob/master/src/drag.ts) and [events.ts](https://github.com/lichess-org/chessground/blob/master/src/events.ts)):
  - `start()` **selects first** (`board.selectSquare(s, orig)`). The drag only becomes "started" once `util.distanceSq(cur.pos, cur.origPos) >= Math.pow(s.draggable.distance, 2)`. If it never starts, it was a click and the selection stays. If the piece was already selected (`orig === previouslySelected`), it gets unselected.
  - Each `requestAnimationFrame`, it runs `util.translate(cur.element, [cur.pos[0] - bounds.left - bounds.width / 16, …])`.
  - The destination is computed geometrically, `board.getKeyAtDomPos(eventPos, board.whitePov(s), s.dom.bounds())`, with no DOM hit test. A move goes through `board.userMove(...)`. There is no explicit return animation: on failure it calls `s.dom.redraw()`, which snaps the piece back.
  - Events: `touchstart` and `mousedown` on the board with `{ passive: false }` ("Cannot be passive, because we prevent touch scrolling and dragging of selected elements."). Move and end listeners are on `document`. Cached bounds are cleared on scroll and resize. It uses no Pointer Events.

## Recommendation for our Next.js app

1. **No dependency.** Add one client hook, `useDragToAct`, of about 100 lines. Drag is only another way to produce the `{verb, source, target}` that click-to-select already sends. The server stays the single judge.
2. **Legal targets.** They come only from the snapshot: `targets(source) = legalActions.filter(a => a.source === source).map(a => a.target)`. Only those zones get the highlight class. Only a drop on one of them emits, and anything else reverts. Put `legalActionSchema` in `@game/shared` (Zod), and have the api re-validate every action. [inference; matches RTT's `view.actions`, see board-rendering.md]
3. **Click or drag.** Movement under 6 px means a click, so the existing `onClick` handles it, which also covers keyboard Enter and Space. Once the threshold is crossed, the drag begins and calls `onSelect(source)`, so the highlight code is shared. After a drag, swallow the trailing click. (chessground pattern, [direct])
4. **Scale.**
   - Do not move the real piece. Render a `position: fixed` ghost in a portal on `document.body`, at the source's `getBoundingClientRect()`. That rect is already on-screen size, so no scale math is needed. Ghost art should fill its box (`background-size: contain`).
   - Find the zone with `document.elementsFromPoint(x, y)` and the first `[data-drop]` element. That also sees spaces under other pieces.
   - The same code handles hand cards outside the board. [inference]
5. **Touch.** Set `touch-action: none` on pieces and cards only. Also set `user-select: none`, and add no `<img draggable>` inside pieces. Treat `pointercancel` as a cancel and revert.
6. **Server round trip.**
   - Send with `socket.timeout(5000).emitWithAck("action", action)`. That method was "Added in v4.6.0" and returns a Promise that rejects on timeout. [direct] [socket.io client API](https://socket.io/docs/v4/client-api/), [emitting events](https://socket.io/docs/v4/emitting-events/)
   - On `{ok:false}` or a timeout, `ghost.animate(...)` back to `translate(0,0)` and then remove it.
   - On `{ok:true}`, keep the ghost until the next snapshot (new `legalActions`) renders the piece at its destination. The existing FLIP or transition then runs from where it lands. [inference]
   - A snapshot that arrives mid-drag cancels the drag, because legality changed.
7. **Accessibility.**
   - Keep pieces, cards and zones as `<button>`s with `aria-label`, and keep click-to-select as the non-drag path. WCAG 2.2 SC 2.5.7: "All functionality that uses a dragging movement for operation can be achieved by a single pointer without dragging…". [direct] [Understanding 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)
   - Add a polite `aria-live` region for "moved / rejected / canceled".
   - Do not use `aria-grabbed`; MDN calls it "considered deprecated". [direct] [MDN aria-grabbed](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-grabbed)
8. **When to revisit.** If we later need a **reorderable hand** with sibling-shift animation, auto-scroll and keyboard dragging, try `@dnd-kit/react` for the hand row only, which sits outside the scaled board. Re-check PR #2184 first. Choose Pragmatic only if we need drags to or from outside the browser (files, other windows).

### Code sketch

```tsx
"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Socket } from "socket.io-client";

export type LegalAction = { verb: string; source: string; target: string };
type Ack = { ok: true } | { ok: false; reason: string };
type Gesture = { source: string; pointerId: number; x0: number; y0: number; rect: DOMRect; dragging: boolean; over: string | null };

const DRAG_START_PX = 6;

export function useDragToAct(
  socket: Socket,
  legal: LegalAction[],
  onSelect: (source: string) => void,
  renderGhost: (source: string) => ReactNode,
) {
  const gesture = useRef<Gesture | null>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const swallowClick = useRef(false);
  const [ghost, setGhost] = useState<{ source: string; rect: DOMRect } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  // A new snapshot means new legality: drop the ghost and cancel any drag in progress.
  useEffect(() => {
    gesture.current = null;
    setGhost(null);
    setOver(null);
  }, [legal]);

  const targetsOf = (source: string) => new Set(legal.filter((a) => a.source === source).map((a) => a.target));

  function dropZoneAt(x: number, y: number) {
    const zone = document.elementsFromPoint(x, y).find((el): el is HTMLElement => el instanceof HTMLElement && el.dataset.drop !== undefined);
    return zone?.dataset.drop ?? null;
  }

  function revert(message: string) {
    setAnnouncement(message);
    const el = ghostRef.current;
    if (!el) return setGhost(null);
    el.animate([{ transform: el.style.transform }, { transform: "translate(0px, 0px)" }], { duration: 200, easing: "ease-out" })
      .finished.then(() => setGhost(null));
  }

  async function finish(e: PointerEvent<HTMLElement>, dropped: boolean) {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    gesture.current = null;
    if (!g.dragging) return;
    swallowClick.current = true;
    setTimeout(() => (swallowClick.current = false));
    setOver(null);
    const action = dropped && g.over ? legal.find((a) => a.source === g.source && a.target === g.over) : undefined;
    if (!action) return revert("Move canceled");
    try {
      const ack: Ack = await socket.timeout(5000).emitWithAck("action", action);
      if (ack.ok) setAnnouncement(`${action.verb}: ${action.source} to ${action.target}`);
      else revert(`Move rejected: ${ack.reason}`);
    } catch {
      revert("No answer from server, move canceled");
    }
  }

  const sourceProps = (source: string) => ({
    "data-source": source,
    onClickCapture: (e: MouseEvent) => {
      if (swallowClick.current) e.stopPropagation();
    },
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (!e.isPrimary || e.button !== 0 || !legal.some((a) => a.source === source)) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      gesture.current = { source, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, rect: e.currentTarget.getBoundingClientRect(), dragging: false, over: null };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const g = gesture.current;
      if (!g || g.pointerId !== e.pointerId) return;
      const dx = e.clientX - g.x0;
      const dy = e.clientY - g.y0;
      if (!g.dragging) {
        if (Math.hypot(dx, dy) < DRAG_START_PX) return;
        g.dragging = true;
        onSelect(g.source);
        setGhost({ source: g.source, rect: g.rect });
      }
      if (ghostRef.current) ghostRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
      const zone = dropZoneAt(e.clientX, e.clientY);
      const next = zone && targetsOf(g.source).has(zone) ? zone : null;
      if (next !== g.over) {
        g.over = next;
        setOver(next);
      }
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => void finish(e, true),
    onPointerCancel: (e: PointerEvent<HTMLElement>) => void finish(e, false),
  });

  const overlay = (
    <>
      {ghost &&
        createPortal(
          <div
            ref={ghostRef}
            aria-hidden
            style={{ position: "fixed", left: ghost.rect.left, top: ghost.rect.top, width: ghost.rect.width, height: ghost.rect.height, pointerEvents: "none", zIndex: 50 }}
          >
            {renderGhost(ghost.source)}
          </div>,
          document.body,
        )}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </>
  );

  return { sourceProps, over, dragging: ghost?.source ?? null, overlay };
}
```

Usage inside the board client component:
- Pieces and cards: `<button {...drag.sourceProps(p.id)} onClick={() => setSelected(p.id)} style={{ touchAction: "none", transform: \`translate(${x}px, ${y}px)\`, opacity: drag.dragging === p.id ? 0.4 : 1 }} />`
- Zones: `<button data-drop={space.id} onClick={() => act(space.id)} className={drag.over === space.id ? "ring-4" : targets.has(space.id) ? "ring-2" : ""} />`
- Render `{drag.overlay}` once.

Here `targets` is `targetsOf(selected)`, and `act(target)` emits the matching legal action. That is the click path the drag reuses.

Self-check before shipping: write a unit test for the pure part (legal targets per source, and the click-or-drag threshold). Then do a manual check on iOS Safari and Android Chrome: drag with the board at a scale ≠ 1, and drag a hand card onto the board, while the server rejects the move.

## Open questions

- Does each game actually need drag? Both RTT and BGA's defaults work click-first. [interp]
- What `legalActions` shape will the NestJS server send? It needs explicit source→target pairs. A flat list of clickable ids is not enough for drag.
- Ack ordering: does the server broadcast the snapshot before or after acking? This decides whether the ghost can flash back to the origin. [inference]
- How does a plain `@dnd-kit/react` 0.5.4 draggable (not sortable) behave inside `transform: scale()`, and does its top-layer popover keep the scaled size? [unverified]
- Pragmatic and native DnD on iOS Safari and Android Chrome today: long-press timing, and whether `dragover` fires reliably. [unverified]
- Should a touch drag on a piece also allow panning, for example with a long-press activation instead of `touch-action: none`? This is a UX decision, to be tested on a phone.
- Is `<img>` draggable by default in our target browsers? This matters only if piece art uses `<img>`. [unverified]

## Contradictions

- **Native DnD on mobile.** Pragmatic's README says "Full feature support in … iOS and Android", and its source carries iOS 15 and Android workarounds. BGA's docs say an HTML DnD example "does not work in mobile browsers, and Chrome currently does not fire most of the events". The BGA page is undated and may be stale. Pragmatic users report that it works, but needs a long press.
- **dnd-kit and scaling.** The new dnd-kit README advertises support for "2D games", yet the scaled-ancestor fix for sortables (PR #2184) is unmerged, and the legacy scale issues were closed without fixes.
- **Drop-time behaviour.** chessground does no return animation and redraws instead. Libraries (dnd-kit `dropAnimation`, 250 ms) animate the drop. I recommend animating only the revert, since the server snapshot drives the success path.

## Sources

**Kept**
- npm registry documents (versions, `time`, licence, peers, unpacked size): [@dnd-kit/core](https://registry.npmjs.org/@dnd-kit/core), [@dnd-kit/react](https://registry.npmjs.org/@dnd-kit/react), [@dnd-kit/dom latest](https://registry.npmjs.org/@dnd-kit/dom/latest), [@atlaskit/pragmatic-drag-and-drop](https://registry.npmjs.org/@atlaskit/pragmatic-drag-and-drop), [react-dnd](https://registry.npmjs.org/react-dnd), [@hello-pangea/dnd](https://registry.npmjs.org/@hello-pangea/dnd). These are the authoritative release facts.
- dnd-kit repo (cloned `main`): [README](https://github.com/clauderic/dnd-kit), [changelog](https://github.com/clauderic/dnd-kit/blob/main/apps/docs/docs/changelog.mdx), the docs for useDroppable, pointer sensor, feedback, accessibility, modifiers, drag-overlay and migration, the legacy installation and pointer-sensor docs, and [getFrameTransform.ts](https://github.com/clauderic/dnd-kit/blob/main/packages/dom/src/utilities/frame/getFrameTransform.ts). Issues and PRs: [#2041](https://github.com/clauderic/dnd-kit/issues/2041), [PR #2184](https://github.com/clauderic/dnd-kit/pull/2184), [#1852](https://github.com/clauderic/dnd-kit/issues/1852), [#1225](https://github.com/clauderic/dnd-kit/issues/1225), [#638](https://github.com/clauderic/dnd-kit/issues/638), [Discussion #2036](https://github.com/clauderic/dnd-kit/discussions/2036). Published files: [@dnd-kit/react index.js](https://cdn.jsdelivr.net/npm/@dnd-kit/react@0.5.4/index.js), [@dnd-kit/react index.d.ts](https://cdn.jsdelivr.net/npm/@dnd-kit/react@0.5.4/index.d.ts), [@dnd-kit/abstract index.d.ts](https://cdn.jsdelivr.net/npm/@dnd-kit/abstract@0.5.4/index.d.ts).
- Pragmatic: [README](https://github.com/atlassian/pragmatic-drag-and-drop), [core CHANGELOG](https://github.com/atlassian/pragmatic-drag-and-drop/blob/main/packages/core/CHANGELOG.md), [element-adapter.ts](https://github.com/atlassian/pragmatic-drag-and-drop/blob/main/packages/core/src/adapter/element-adapter.ts), [about](https://atlassian.design/components/pragmatic-drag-and-drop/about), [platform constraints](https://atlassian.design/components/pragmatic-drag-and-drop/web-platform-design-constraints/), [element adapter](https://atlassian.design/components/pragmatic-drag-and-drop/core-package/adapters/element/about), [Discussion #93](https://github.com/atlassian/pragmatic-drag-and-drop/discussions/93).
- [hello-pangea README](https://github.com/hello-pangea/dnd) and [reparenting.md](https://github.com/hello-pangea/dnd/blob/main/docs/guides/reparenting.md). [react-dnd commits](https://github.com/react-dnd/react-dnd/commits/main).
- Specs and docs: [WHATWG DnD](https://html.spec.whatwg.org/multipage/dnd.html), [W3C Pointer Events](https://www.w3.org/TR/pointerevents/), [MDN touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action), [MDN setPointerCapture](https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture), [MDN elementFromPoint](https://developer.mozilla.org/en-US/docs/Web/API/Document/elementFromPoint), [MDN elementsFromPoint](https://developer.mozilla.org/en-US/docs/Web/API/Document/elementsFromPoint), [MDN aria-grabbed](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-grabbed), [WCAG 2.2 Understanding 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html), [BCD draggable](https://bcd.developer.mozilla.org/bcd/api/v0/current/html.global_attributes.draggable.json), [Next.js use client](https://nextjs.org/docs/app/api-reference/directives/use-client), socket.io [client API](https://socket.io/docs/v4/client-api/) and [emitting events](https://socket.io/docs/v4/emitting-events/).
- Platforms: [BGA libs](https://doc.studio.boardgamearena.com/framework-documentation/front-end/libs/), [BGA Draggable](https://doc.studio.boardgamearena.com/framework-documentation/front-end/libs/draggable/), [RTT world.md](https://www.rally-the-troops.com/docs/module/world.md), [RTT client.js](https://www.rally-the-troops.com/common/client.js), [boardgame.io CHANGELOG](https://github.com/boardgameio/boardgame.io/blob/main/docs/documentation/CHANGELOG.md), chessground [drag.ts](https://github.com/lichess-org/chessground/blob/master/src/drag.ts) and [events.ts](https://github.com/lichess-org/chessground/blob/master/src/events.ts).

**Rejected or deprioritized**
- Bundle-size sites such as bundlephobia: not primary. I used npm `unpackedSize` and Pragmatic's own "~4.7kB" claim, and left minified and gzipped sizes unverified.
- react-dnd docs site: JS-rendered, and the extraction returned only navigation. The touch backend README on raw GitHub returned 404.
- The Pragmatic drag-previews URL `core-package/drag-previews` returned 404 (moved). I used the platform-constraints page instead.
- Apple's archived "WebKit DOM Programming Topics: Dragging and Dropping" (2017): stale. It was seen only in search results and not used as evidence.
- Blogs and listicles comparing DnD libraries: excluded, as the task required.

## Method note

- **Read raw:** the npm registry JSON (version `time` maps and `latest` manifests), the cloned dnd-kit, Pragmatic and hello-pangea repos (README, docs `.mdx`, CHANGELOG, `getFrameTransform.ts`), and the jsDelivr package files.
- **Read through the fetch tool's "answer" extraction mode,** which quotes the page through a summarizer: GitHub issues, PRs and discussions, `Feedback.ts`, `element-adapter.ts`, the chessground sources, RTT `client.js` and `world.md`, the BGA pages, and the MDN, W3C, WHATWG, WCAG, Next.js and socket.io pages. Quotes from those are faithful to the extracted text but were not character-checked.
- **Release dates** come from the registry `time` field.
- **Code sketch:** not compiled or run. It assumes an `"action"` event with an ack `{ok, reason}` that the api does not have yet (`@game/shared` currently exports only `helloSchema`).
