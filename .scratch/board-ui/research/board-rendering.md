As of 2026-12-29

# Research: How to draw a board-game UI (DOM vs SVG vs Canvas/WebGL) for our Next.js + socket.io app

## Question

What should draw the board, pieces, cards, hand, animations and zoom in `web/` (Next.js 16.5.3, React 19.3.1, Tailwind 4, socket.io-client; server-authoritative NestJS)? The question is answered by reading how Board Game Arena (BGA) and Rally the Troops (RTT) render, plus the platform specs and docs.

**Short answer:** use plain DOM. Make the board a `div` with a background image. Spaces are absolutely positioned clickable elements at authored pixel coordinates, and pieces are absolutely positioned elements. Animate with CSS transitions, or with FLIP via `Element.animate`. Scale the whole board with one CSS scale. Both platforms work this way, and neither uses canvas or WebGL for game rendering.

Evidence labels: **[direct]** means the source says or shows it. **[interp]** means my reading of the source. **[inference]** means my own reasoning. **[unverified]** means I could not confirm it from a primary source.

---

## Board Game Arena

- **Framework.** The client entry point is `modules/js/Game.js`, an ES module that exports a `Game` class. Legacy Dojo components load through `importDojoLibs(["ebg/counter", "ebg/stock"])`, and newer ES libraries through `globalThis.importEsmLib('bga-animations', '1.x')`. [direct] [BGA: Game interface logic overview](https://doc.studio.boardgamearena.com/framework-documentation/front-end/game-interface-logic/)
- **UI is an HTML string put into a div.** The docs example is `this.bga.gameArea.getElement().insertAdjacentHTML('beforeend', html)` inside `setup()`. [direct] [BGA: Game area](https://doc.studio.boardgamearena.com/framework-documentation/front-end/game-interface-logic/game-area/). The old PHP `.tpl`/`.view.php` templates are marked "Deprecated" in favour of generating the template from JS. [direct] [BGA wiki: Game layout](https://en.doc.boardgamearena.com/Game_layout:_view_and_template:_yourgamename.view.php_and_yourgamename_yourgamename.tpl)
- **State model.** `setup(gamedatas)` builds the UI from the full current state on game start, refresh (F5) and server-side undo. After that, `notif_*` handlers apply incremental changes. [direct] [BGA overview](https://doc.studio.boardgamearena.com/framework-documentation/front-end/game-interface-logic/)
- **Art is CSS sprites on divs.** The docs say "you must use CSS sprites: combine several images into a single sprite sheet". Other guidance on the same page:
  - Use WebP when possible, JPEG for boards and cards, and PNG sprite sheets for non-square tokens. SVG is for icons and vector art.
  - Keep images at or below 4096×4096 because of mobile texture limits, and use about a dozen files of at most 2 MB each.
  - Ship art at higher resolution than needed and scale it down with `background-size`, so browser zoom stays sharp.

  [direct] [BGA: Game art](https://doc.studio.boardgamearena.com/framework-documentation/front-end/game-art/). The legacy Stock component draws each item as a `<div class="stockitem" style="background-image:…">` and picks the sprite cell with `background-position` in multiples of -100%. [direct] [BGA wiki: Stock](https://en.doc.boardgamearena.com/Stock)
- **Cards.** Stock is deprecated ("don't use it for new projects"), replaced by **bga-cards**. In bga-cards:
  - Cards are two-faced (`setupFrontDiv` / `setupBackDiv`) and the library animates flips.
  - Sprite positioning is set in `setupFrontDiv` through `backgroundPositionX/Y`, or by setting data attributes and positioning in CSS.
  - The library animates moves between stocks: `LineStock`, `HandStock`, `VoidStock`, slot and grid stocks, and decks.

  [direct] [BGA: bga-cards](https://doc.studio.boardgamearena.com/framework-documentation/front-end/libs/bga-cards/), [BGA: libs index](https://doc.studio.boardgamearena.com/framework-documentation/front-end/libs/). The older community repo thoun/bga-cards describes a card as a `card-sides` div holding front and back divs, and is now marked "DEPRECATED". [direct] [GitHub thoun/bga-cards](https://github.com/thoun/bga-cards)
- **Other components.** These Dojo/UMD libraries are still listed as current, not deprecated: Zone ("Arrange game elements within an area"), Scrollmap ("Scrollable game areas"), Draggable, and Counter. [direct] [BGA libs](https://doc.studio.boardgamearena.com/framework-documentation/front-end/libs/)
- **Animations.**
  - Current advice is "Use the BgaAnimations library to do animations." [direct] [BGA gameui](https://doc.studio.boardgamearena.com/framework-documentation/front-end/game-interface-logic/gameui/)
  - bga-animations "relies on the Element.animate function". It is Promise-based (`await animationManager.slideAndAttach(el, dest)`) and "can handle container scaling and rotation during animations, which the Dojo animations available through 'this' cannot".
  - It usually **clones** the element and may change its DOM parent, so the docs say to style with class selectors rather than ID or parent selectors. It warns that absolutely positioned elements may not animate as expected.

  [direct] [BGA: bga-animations](https://doc.studio.boardgamearena.com/framework-documentation/front-end/libs/bga-animations/)
  - The legacy `this.bga.gameui.slideToObject()` still exists. `bgaAnimationsActive()` turns animations off in fast replay and when the tab is hidden. [direct] [BGA gameui](https://doc.studio.boardgamearena.com/framework-documentation/front-end/game-interface-logic/gameui/)
- **Zoom and responsive layout.**
  - bga-zoom: "The game area is scaled using CSS zoom. Old Dojo animations are not compatible with it". Options include `autoZoom.expectedWidth` and a zoom level kept in localStorage. [direct] [BGA: bga-zoom](https://doc.studio.boardgamearena.com/framework-documentation/front-end/libs/bga-zoom/)
  - Platform autoscale: games declare `game_interface_width.min` (default 740 px), and "BGA applies CSS `zoom` to the game content". The docs add: "Autoscaling is not a substitute for adapting your interface to narrow screens … Use responsive CSS". [direct] [BGA wiki: Your game mobile version](https://en.doc.boardgamearena.com/Your_game_mobile_version)
- **3D view.**
  - `Display3D` "provides a 3D view for one or more HTML elements" and takes `elements: HTMLElement[]` "transformed by the 3D view". [direct] [BGA: 3D view](https://doc.studio.boardgamearena.com/framework-documentation/front-end/game-interface-logic/display-3d/)
  - My reading is that it transforms the existing DOM, probably with CSS 3D transforms, rather than drawing to WebGL. [interp] The page does not name the technique. [unverified]
- **Canvas/WebGL.** None of the framework pages I read offer a canvas or WebGL rendering path. The art page mentions only raster images and SVG. [interp] Whether individual BGA games use canvas on their own is [unverified].
- **Note on the task URLs.** Several old wiki URLs now return 404, including `Game_interface_logic:_yourgamename.js` and `Game_art:_img_directory`. The docs have moved to `doc.studio.boardgamearena.com`.

## Rally the Troops

- **Architecture.**
  - One server process with SQLite. The browser connects over a websocket.
  - "A redacted version of this game state is sent to the clients", and that view object contains the list of legal actions.
  - A click sends an action. The server processes it and "sends out a new view object to all the clients".

  [direct] [RTT: Architecture](https://www.rally-the-troops.com/docs/overview/architecture.md). The server-side `rules.js` provides `view(game, player)` and `action(game, player, verb, noun)`. The client's `send_action` "does nothing and returns false" if the action is not in the legal list. [direct] [RTT: Module overview](https://www.rally-the-troops.com/docs/overview/module.md). This is the same setup as ours.
- **Client contract.** `play.js` implements `on_init(scenario, options, static_view)` and `on_update()`, which is "called whenever the 'view' object has updated". The shared `client.js` provides the header, log, chat, replay and "panning and zooming the main board display". [direct] [RTT: world.md](https://www.rally-the-troops.com/docs/module/world.md), [module.md](https://www.rally-the-troops.com/docs/overview/module.md)
- **Everything is HTML elements.**
  - In the `world` library, "Each 'thing' corresponds to an HTML element". That covers pieces, cards, markers, clickable board areas and containers.
  - `define_board("#map", 1950, 1688)` fixes the board's logical pixel size.
  - `.layout(rect)` "define[s] clickable areas on the board".
  - `.action()` adds class `action` when an element is clickable, so CSS can highlight it.

  [direct] [RTT: world.md](https://www.rally-the-troops.com/docs/module/world.md)
  - In the shipped `world.js` I found no `canvas` and no `createElementNS`, so it creates no SVG nodes. [direct] [13-minutes/world.js](https://www.rally-the-troops.com/13-minutes/world.js)
  - Stacks are laid out with `child.style.left = x + "px"; child.style.top = y + "px"; child.style.zIndex = z`. [direct] same file
- **The map is a background image.** Andean Abyss uses `#map { width:1650px; height:2550px; background-size:cover }` with `url(map75.avif)`, switched to `map150.avif` under `@media (min-resolution: 97dpi)`. Its pieces are divs with SVG background images (`.farc.guerrilla { background-image:url(images/farc_guerrilla.svg) }`). [direct] [andean-abyss/play.css](https://www.rally-the-troops.com/andean-abyss/play.css)
- **An older hand-written module uses the same approach.**
  - Wilderness War builds every space, leader, unit and card once as an absolutely positioned `div` at startup.
  - `on_update` recomputes `style.left/top/zIndex` and toggles classes such as `highlight`, `selected` and `offmap`. Nothing is rebuilt.
  - That is about 141 spaces plus 151 pieces plus cards, all as DOM elements.

  [interp] This was read through the fetch tool's extraction mode: [wilderness-war/play.js](https://www.rally-the-troops.com/wilderness-war/play.js). Its CSS has `.leader, .unit, .marker { transition: left 200ms, top 200ms }` and sprites using `background-position`. [interp] [wilderness-war/play.css](https://www.rally-the-troops.com/wilderness-war/play.css)
- **Coordinates are authored in an SVG file but rendered as DOM.** `andean-abyss/tools/layout.svg` is an Inkscape file (1650×2550) that embeds `../map75.jpg` and contains labelled `<ellipse>`s such as `inkscape:label="Atlantico Govt" cx="619.15" cy="503.72"`. [direct] [andean-abyss/tools/layout.svg](https://www.rally-the-troops.com/andean-abyss/tools/layout.svg). The script that turns it into JS data is [unverified]: git.rally-the-troops.com returned HTTP 401 to my fetcher.
- **How updates are applied.**
  - `begin_update()` empties each container with `replaceChildren()`. The module then re-populates from the view, and `end_update()` lays out stacks and writes the class attribute.
  - The elements themselves are persistent objects defined once in `on_init`. So the arrangement is rebuilt from the snapshot on every update, but element identity is kept. [direct] [13-minutes/world.js](https://www.rally-the-troops.com/13-minutes/world.js)
- **Animation is hand-rolled FLIP.**
  - `_remember_position` stores `getBoundingClientRect()` of each element and its `offsetParent` before the update.
  - `_animate_end` then calls `e.animate([{transform: translate(dx,dy) rotate(old)}, {transform: translate(0,0) rotate(new)}], {duration, easing:"ease"})`, adjusted by the inverse of the map and panzoom scale.
  - Because it measures relative to the parent rect, it handles moves **between parents**, for example from hand to board.

  [direct] [13-minutes/world.js](https://www.rally-the-troops.com/13-minutes/world.js). It is turned on per thing with `.animate(duration)`; "Without it, any position changes will be instantaneous." [direct] [world.md](https://www.rally-the-troops.com/docs/module/world.md)
- **Zoom and pan.**
  - `client.js` scales the board with `transform: scale(…)` on an inner element and resizes the wrapper to match.
  - Pan uses native scroll (`scrollLeft/scrollTop`). It adds pinch-zoom with clamping, ctrl+wheel zoom and momentum scrolling.
  - It has "fit width" and "fit both" modes, and `play.html` declares `<main data-min-zoom="0.5" data-max-zoom="2.0">`.

  [direct] [common/client.js](https://www.rally-the-troops.com/common/client.js), [module.md](https://www.rally-the-troops.com/docs/overview/module.md)
- **Stated rationale.** The docs give none for choosing DOM. The only related guidance is "The client doesn't need to be fancy … present the spaces and pieces at their approximate locations". [direct] [RTT: guide](https://www.rally-the-troops.com/docs/module/guide.md). Any rationale beyond that is [unverified].

## General trade-offs

| Concern | DOM (HTML/CSS) | SVG (inline) | Canvas / WebGL |
|---|---|---|---|
| Clicks / hit testing | Native per element, plus `:hover` | Native per shape, so it suits non-rectangular regions | Manual: you test points yourself, e.g. `isPointInPath` returns whether "the specified point is contained in the current or specified path" [direct] [MDN isPointInPath](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/isPointInPath) |
| Accessibility | Native `<button>`, focus and labels | Elements are in the accessibility tree; needs ARIA [inference] | Spec: "Authors should not use the canvas element … when a more suitable element is available". Interactive canvas needs focusable fallback content mapped one-to-one [direct] [WHATWG canvas](https://html.spec.whatwg.org/multipage/canvas.html). MDN calls it "an otherwise non-accessible element" [direct] [MDN canvas basic usage](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Basic_usage) |
| Styling | CSS/Tailwind classes; highlight states are a class toggle (both platforms do this) | CSS works on SVG | Redraw in code |
| Animation | CSS transitions, and WAAPI (`Element.animate`) for FLIP | Same | Write your own loop |
| Scale | Tens to hundreds of elements are proven in production (RTT about 300+ divs per board) [direct, see RTT] | Similar | Wins only for thousands of moving objects or effects [inference] |
| Resize / zoom | One `transform: scale()` or CSS `zoom` on a wrapper (RTT and BGA) | Built in via `viewBox` [inference] | Must handle DPR and resize yourself [inference] |

- **WAAPI.** It "was designed to underlie implementations of both CSS Animations and CSS Transitions … one of the most performant ways to animate on the Web", and it exposes a `finished` promise. [direct] [MDN Using WAAPI](https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API/Using_the_Web_Animations_API)
- **React identity matters for animation.**
  - Keys let React "identify the item throughout its lifetime" even when it is reordered. [direct] [react.dev rendering lists](https://react.dev/learn/rendering-lists)
  - But "keys are not globally unique. They only specify the position *within the parent*". When a subtree is removed or moved, React destroys and re-creates the DOM. [direct] [react.dev preserving state](https://react.dev/learn/preserving-and-resetting-state)
  - Consequence [inference]: a piece rendered inside `<Space>` A and then inside `<Space>` B gets a **new** DOM node, so a CSS transition cannot run. Either render all pieces as one flat keyed list under the board, or use FLIP (measure before, then `useLayoutEffect`, then `el.animate`), as RTT does.
  - `useLayoutEffect` "fires before the browser repaints the screen" and is meant for layout measurement, but it "can hurt performance". [direct] [react.dev useLayoutEffect](https://react.dev/reference/react/useLayoutEffect)
- **Rendering from a state snapshot.** RTT rebuilds the arrangement from each full redacted view. BGA builds from the full state at `setup` and applies diffs via notifications. boardgame.io's React `Client` passes `G`, `ctx`, `moves`, `isActive` and `playerID` to your `board` component as props, so its board is a render of state. [direct] [boardgame.io Client.md](https://raw.githubusercontent.com/boardgameio/boardgame.io/main/docs/documentation/api/Client.md). The React-shaped equivalent is RTT's model: snapshot in, render out. [inference]

## Recommendation for our Next.js app

The approach is DOM-first and copies RTT's model in React, with no new dependencies.

1. **Board.**
   - One client component with a fixed logical size, e.g. `width:1600px; height:1000px; background-image:url(/board.avif)`.
   - Provide a 2× asset via `image-set` or a media query, as RTT does with its 75/150 images.
   - All coordinates are board pixels.
   - Spaces and zones are absolutely positioned `<button>`s with `aria-label`, placed from a static `layout` object of `{id: {x, y, w, h}}`.
   - Author coordinates by drawing labelled shapes over the board image in an SVG editor (RTT's `layout.svg`), or by hand-typing them for a small board.
2. **Pieces.**
   - Render every piece as one **flat keyed list** directly under the board element (`key={piece.id}`), never nested inside a space.
   - Position each piece with `transform: translate(x, y)` computed by a pure `layoutPieces(state, layout)`. Stack offsets come from index-in-space, like RTT's stack layout.
   - Art: SVG or WebP via `background-image`, or an `<img>`.
   - Then `transition: transform 300ms ease` gives movement animation for free, and React keeps the node because the key and parent stay the same.
3. **Cards and hand.**
   - The hand is a flex row of `<button>` cards at the bottom, outside the scaled board, so it stays readable at any zoom.
   - Show card art with a sprite and `background-position`, or one image per card. Flip with a CSS 3D transform on a front/back pair (the bga-cards pattern).
   - Cards change parent (hand → board/discard), so animate those moves with a small FLIP hook:
     - before commit, store `getBoundingClientRect()` by card id;
     - in `useLayoutEffect`, compute the delta and run `el.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}], {duration:300, easing:'ease'})`;
     - divide the delta by the board scale (RTT does this).
4. **Animations.**
   - Use CSS transitions first and WAAPI-based FLIP second. Skip both under `prefers-reduced-motion`, when the tab is hidden, and when replaying many events (BGA's `bgaAnimationsActive` rule).
   - Animate only on receipt of a server snapshot, never from client prediction.
5. **Zoom and fit.**
   - Wrap the board in an `overflow:auto` container and pan with native scroll (RTT).
   - Compute `scale = containerWidth / boardWidth` with a `ResizeObserver` and apply `transform: scale()` plus an outer sized box, as RTT does. CSS `zoom`, as BGA does, is the alternative.
   - Add +/- buttons and keep the scale in localStorage (bga-zoom pattern). Pinch-zoom comes later.
6. **State and input.**
   - The server sends each player a redacted view plus a `legalActions` list (RTT's `view.actions`).
   - The client marks clickable elements with a class when they appear in that list. A click emits `{verb, noun}` over socket.io, and the server validates.
   - No client-side rules beyond "is this in legalActions".
7. **Avoid.**
   - **Canvas/WebGL** (pixi, three, konva): you would rebuild hit testing, focus and accessibility yourself (WHATWG/MDN), and neither platform needs it at this scale.
   - **Nesting pieces inside space components**: React remounts them on every move, which kills transitions (react.dev).
   - **Animation or DnD libraries** until a concrete need appears. Both platforms use click-to-select plus legal-action highlighting; BGA offers Draggable only as an option.
   - **Index keys or random keys** (react.dev).

Use SVG only where it earns its place: piece and icon art, non-rectangular hit regions (an inline `<svg>` overlay with `<path>` click targets), and drawn lines or routes.

## Open questions

- Which game or games, and is board art available? This decides between a background image with authored coordinates and a CSS grid (a square-grid game needs no art and no layout file).
- Hidden information: does the NestJS server already send per-player redacted views and legal actions, as RTT does?
- Is drag-and-drop required on touch? Both reference platforms default to click-to-select. [interp]
- Could React 19.3's `<ViewTransition>` or the View Transitions API replace the FLIP hook? I did not check this against the installed React or Next docs. [unverified]
- CSS `zoom` versus `transform: scale()`: the layout difference could not be confirmed, because MDN `zoom` extraction failed. RTT's FLIP divides by scale, and bga-zoom says old Dojo animations are "not compatible" with CSS zoom, so both affect measurement. [interp]
- Exactly how BGA 3D renders, and whether RTT turns `layout.svg` into data with a script. [unverified]

## Contradictions

- **Zoom technique.** BGA uses CSS `zoom` (bga-zoom and platform autoscale), while RTT uses `transform: scale()`. Both work; each forces animation code to account for scale.
- **Animated element.** bga-animations usually **clones** the element and may reparent it. RTT's world.js animates the **real** element in place. BGA also warns that "Animating absolutely positioned elements might not behave as expected", yet RTT animates exactly such elements.
- **Doc locations.** The BGA wiki URLs given in the task (`Game_interface_logic:_yourgamename.js`, `Game_art:_img_directory`) now return 404. The current docs are at doc.studio.boardgamearena.com, and some old wiki pages (Stock, mobile, layout) still resolve.

## Sources

**Kept**
- BGA Studio: [front-end overview](https://doc.studio.boardgamearena.com/framework-documentation/front-end/game-interface-logic/), [game area](https://doc.studio.boardgamearena.com/framework-documentation/front-end/game-interface-logic/game-area/), [gameui](https://doc.studio.boardgamearena.com/framework-documentation/front-end/game-interface-logic/gameui/), [3D view](https://doc.studio.boardgamearena.com/framework-documentation/front-end/game-interface-logic/display-3d/), [libs index](https://doc.studio.boardgamearena.com/framework-documentation/front-end/libs/), [bga-animations](https://doc.studio.boardgamearena.com/framework-documentation/front-end/libs/bga-animations/), [bga-cards](https://doc.studio.boardgamearena.com/framework-documentation/front-end/libs/bga-cards/), [bga-zoom](https://doc.studio.boardgamearena.com/framework-documentation/front-end/libs/bga-zoom/), [game art](https://doc.studio.boardgamearena.com/framework-documentation/front-end/game-art/). These are the official current docs.
- BGA wiki: [Stock](https://en.doc.boardgamearena.com/Stock), [mobile version](https://en.doc.boardgamearena.com/Your_game_mobile_version), [layout/template (deprecated)](https://en.doc.boardgamearena.com/Game_layout:_view_and_template:_yourgamename.view.php_and_yourgamename_yourgamename.tpl). Used for sprites, autoscale and legacy context.
- [thoun/bga-cards (GitHub)](https://github.com/thoun/bga-cards): the deprecated predecessor of bga-cards, used for the card DOM structure.
- RTT docs: [world.md](https://www.rally-the-troops.com/docs/module/world.md), [module overview](https://www.rally-the-troops.com/docs/overview/module.md), [architecture](https://www.rally-the-troops.com/docs/overview/architecture.md), [guide](https://www.rally-the-troops.com/docs/module/guide.md).
- RTT shipped code: [common/client.js](https://www.rally-the-troops.com/common/client.js), [13-minutes/world.js](https://www.rally-the-troops.com/13-minutes/world.js), [13-minutes/play.js](https://www.rally-the-troops.com/13-minutes/play.js), [wilderness-war/play.js](https://www.rally-the-troops.com/wilderness-war/play.js), [wilderness-war/play.css](https://www.rally-the-troops.com/wilderness-war/play.css), [andean-abyss/play.css](https://www.rally-the-troops.com/andean-abyss/play.css), [andean-abyss/tools/layout.svg](https://www.rally-the-troops.com/andean-abyss/tools/layout.svg).
- Specs and docs: [WHATWG canvas](https://html.spec.whatwg.org/multipage/canvas.html), [MDN canvas basic usage](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Basic_usage), [MDN isPointInPath](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/isPointInPath), [MDN Using WAAPI](https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API/Using_the_Web_Animations_API), [react.dev rendering lists](https://react.dev/learn/rendering-lists), [react.dev preserving state](https://react.dev/learn/preserving-and-resetting-state), [react.dev useLayoutEffect](https://react.dev/reference/react/useLayoutEffect), [boardgame.io Client.md](https://raw.githubusercontent.com/boardgameio/boardgame.io/main/docs/documentation/api/Client.md).

**Rejected or deprioritized**
- git.rally-the-troops.com: HTTP 401 to the fetcher. I read the same files where www.rally-the-troops.com serves them ("all of the files in the module will be available on the web").
- Old BGA wiki pages for game interface logic and game art: 404, moved.
- MDN `Element.animate` and CSS `zoom` pages: extraction came back incomplete, so I used the WAAPI guide instead and left the zoom details unverified.
- The boardgame.io site: JS-rendered, so I used the raw GitHub markdown instead.
- Third-party blogs on FLIP and canvas versus DOM: not primary. RTT's world.js serves as the primary FLIP example.

## Method note

I read the RTT `world.md`, `module.md`, `architecture.md`, `client.js`, `world.js` and `layout.svg` raw. Many other pages went through the fetch tool's "answer" extraction mode, which quotes the page through a summarizer: the BGA pages, the Wilderness War and Andean Abyss JS/CSS, and the MDN, WHATWG and React pages. Quotes from those are faithful to the extracted text but were not character-checked against the raw page.
