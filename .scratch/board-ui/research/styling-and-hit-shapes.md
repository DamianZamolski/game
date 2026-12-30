As of 2026-12-30

# Research: Styling without (or with) Tailwind, and non-rectangular hit areas for board spaces

## Question

1. What could replace Tailwind 4.3.5 in `web/` (Next.js 16.5.3, App Router, Turbopack, React 19.3.1)? Candidates are a classless framework such as Pico CSS, plain CSS Modules with a reset, tokens only, or zero-runtime CSS-in-JS. Most of the UI will be images and SVG. The rest is lobby, forms, buttons and dialogs.
2. Can an HTML element have a non-rectangular hit area, for example a hex tile that only takes clicks inside the hexagon? Which approach fits the plain-DOM board chosen in `board-rendering.md`?

**Short answer.**
- **Q1.** Keeping Tailwind is the cheapest option. It is already wired up, the Next.js docs recommend it, and it only emits the classes you use. Write board-specific CSS in CSS Modules next to it.
  - If you want Tailwind gone, the zero-dependency replacement is CSS Modules + a reset of about 20 lines + custom-property tokens in `globals.css`. That touches 5 files plus the lockfile.
  - Avoid Pico. The project is archived ("Pico CSS is no longer maintained", v2.1.1 is the final release). Its classless build is about 71 KB minified. It also styles every `<button>`, and the board's spaces are `<button>`s.
- **Q2.** Yes. `clip-path: polygon(...)` limits hit testing by spec: "pointer-events must not be dispatched on the clipped-out (non-visible) regions". `border-radius` (and `corner-shape`) do too. `mask-image` does not, and neither does an `<img>`'s alpha channel.
  - For a hex board, use an absolutely positioned `<button>` with a hexagon `clip-path`.
  - Keyboard focus still works, but the outline is clipped away. Draw the focus indicator inside the shape.

Evidence labels: **[direct]** means the source says or shows it. **[interp]** means my reading of the source. **[inference]** means my own reasoning. **[unverified]** means I could not confirm it from a primary source.

---

## Q1. Styling options

### What the project has now

- `web/package.json` has the devDependencies `tailwindcss` 4.3.5 and `@tailwindcss/turbopack` 4.3.5. There is no `postcss.config.*` in `web/`. [direct] (`web/package.json`)
- `web/next.config.ts` has `turbopack.rules["*.css"] = { loaders: ["@tailwindcss/turbopack"], as: "*.css" }`. [direct] (`web/next.config.ts`)
- `web/app/globals.css` contains `@import "tailwindcss"`, an `@theme inline` block mapping `--background`/`--foreground` and the Geist fonts, a dark-mode `:root`, and a `body` rule. [direct] (`web/app/globals.css`)
- Tailwind classes appear in `web/app/layout.tsx` (`h-full antialiased`, `min-h-full flex flex-col`) and in `web/app/page.tsx`, which is the untouched create-next-app template. [direct]
  - I could not grep the rest of `web/`, because this session had no shell. [unverified]
- This version of Next.js documents Tailwind through the Turbopack loader. The `postcss.config.mjs` route is only for `--webpack`/Rspack. [direct] [Next docs: CSS](../../../web/node_modules/next/dist/docs/app/getting-started/css.md) (`web/node_modules/next/dist/docs/app/getting-started/css.md`)

### Next.js built-in options (zero dependencies)

- **The options the docs list:** Tailwind, CSS Modules, Global CSS, External Stylesheets, Sass and CSS-in-JS. [direct] (`docs/app/getting-started/css.md`)
- **CSS Modules.** "CSS Modules locally scope CSS by generating unique class names", in any `.module.css` file imported in `app/`. [direct] (same file)
  - Turbopack runs them natively through Lightning CSS. The only listed gap is "low-usage CSS Modules features (like `:local/:global` as standalone pseudo-classes)". [direct] (`docs/app/api-reference/turbopack.md`, "CSS and styling" table)
- **Global CSS caveat.** The docs say global styles can be imported in any layout, page or component, "However … this currently does not remove stylesheets as you navigate between routes which can lead to conflicts". [direct] (`docs/app/getting-started/css.md`)
  - [inference] Importing a classless framework only in a lobby layout would not keep it off the game route after client-side navigation. It has to be scoped by selector, as Pico's `.conditional` build does, or be global.
- **The docs' own recommendation.** "**Use Tailwind CSS** for most styling needs … Use CSS Modules for component-specific styles when Tailwind utilities aren't sufficient." [direct] (`docs/app/getting-started/css.md`, "Recommendations")
- **External stylesheets.** "Stylesheets published by external packages can be imported anywhere in the `app` directory", e.g. `import 'bootstrap/dist/css/bootstrap.css'`. [direct] (same file)
- **Sass.** Built in after `pnpm add -D sass`, with `.module.scss` supported. [direct] (`docs/app/guides/sass.md`). Under Turbopack, `sassOptions.functions` is not supported. [direct] (`docs/app/api-reference/turbopack.md`)
- **Modern CSS through Lightning CSS.** The Turbopack table lists "CSS Nesting — Supported — Lightning CSS supports modern CSS nesting". It also lists "@import syntax", and "PostCSS — Supported — Automatically processes PostCSS config files". [direct] (`docs/app/api-reference/turbopack.md`)
  - The default browser targets are Chrome/Edge/Firefox 111 and Safari 16.4. [direct] (`docs/architecture/supported-browsers.md`)
- **Baseline status (webstatus.dev):**
  - Nesting: `widely`, low 2023-12-11, high 2026-06-11. [direct] [webstatus nesting](https://api.webstatus.dev/v1/features/nesting)
  - Cascade layers: `widely`, low 2022-03-14. [direct] [webstatus cascade-layers](https://api.webstatus.dev/v1/features/cascade-layers)
  - Custom properties: `widely`, low 2017-04-05. [direct] [webstatus custom-properties](https://api.webstatus.dev/v1/features/custom-properties)
  - [inference] Next's default targets (Chrome 111, Safari 16.4) are older than nesting's Baseline date, so Lightning CSS presumably lowers nested rules for those targets. All three features are safe to write today.
- **Small resets you can paste in (no dependency):**
  - Josh Comeau's reset is roughly 15 rules: `box-sizing: border-box`, `*:not(dialog){margin:0}`, `body{line-height:1.5}`, `img, picture, video, canvas, svg {display:block; max-width:100%}`, `input, button, textarea, select {font: inherit}`, `text-wrap` rules and `#root, #__next {isolation:isolate}`. It was "Last updated on November 20th, 2026". [direct] [Josh Comeau: A Modern CSS Reset](https://www.joshwcomeau.com/css/custom-css-reset/)
  - Andy Bell's reset is similar and adds `text-size-adjust: none`, `ul[role='list']` and `:target { scroll-margin-block: 5ex }`. [direct, via extraction] [Piccalil: A (more) Modern CSS Reset](https://piccalil.li/blog/a-more-modern-css-reset/)
  - modern-normalize 3.0.1 (MIT, 7,999 B unpacked) is a normalizer, not a reset. It "Includes only normalizations for the latest Chrome, Firefox, and Safari" and "Sets `box-sizing: border-box`". [direct] [npm](https://registry.npmjs.org/modern-normalize/latest), [GitHub](https://github.com/sindresorhus/modern-normalize)
  - Tailwind's Preflight is "Built on top of modern-normalize". Dropping Tailwind also drops Preflight, so a reset has to replace it. [direct] [Tailwind: Preflight](https://tailwindcss.com/docs/preflight)

### Classless frameworks

**Pico CSS (`@picocss/pico`)**

- **Maintenance: archived.** The README says: "## Pico CSS is no longer maintained. v2.1.1 is the final release … The repositories are archived. No new issues, PRs or releases. … Nothing breaks. npm, the jsDelivr CDN and picocss.com stay online for the long term." [direct] [GitHub picocss/pico](https://github.com/picocss/pico)
  - npm `latest` is 2.1.1, published 2025-03-15, MIT. [direct] [npm registry](https://registry.npmjs.org/@picocss/pico)
- **The classless build.** "In this version, `<header>`, `<main>`, and `<footer>` inside `<body>` act as containers to define a centered or a fluid viewport." The files are `pico.classless.min.css` and `pico.fluid.classless.min.css`. To change the root container, recompile with Sass (`$semantic-root-element: "#root"`, "Useful for React, Gatsby, or Next.js"). [direct] [Pico: Class-less version](https://picocss.com/docs/classless)
  - [inference] In this app, `body > main` only matches if the page renders `<main>` directly inside `<body>`. Today `web/app/page.tsx` wraps it in a `<div>`.
- **The conditional build.** "Pico offers a `.conditional` version that restricts styling to elements within `.pico` class containers. The remaining minimal `:root` reset ensures typography consistency across your entire site." [direct] [Pico: Conditional styling](https://picocss.com/docs/conditional)
  - Classless + conditional ships only as color variants, e.g. `/css/pico.classless.conditional.zinc.min.css`. [direct] [jsDelivr file list 2.1.1](https://data.jsdelivr.com/v1/package/npm/@picocss/pico@2.1.1/flat)
- **Size (minified, uncompressed, v2.1.1):**

  | File | Size |
  |---|---|
  | `pico.min.css` | 83,319 B |
  | `pico.classless.min.css` | 71,040 B |
  | `pico.fluid.classless.min.css` | 70,624 B |
  | `pico.conditional.min.css` | 86,985 B |
  | `pico.classless.conditional.zinc.min.css` | 74,412 B |

  [direct] [jsDelivr](https://data.jsdelivr.com/v1/package/npm/@picocss/pico@2.1.1/flat). I did not measure gzip or brotli sizes. [unverified]
- **Importing it in Next.** npm `main` is `css/pico.min.css` and the registry document shows no `exports` field. [direct] [npm latest](https://registry.npmjs.org/@picocss/pico/latest)
  - [interp] A deep import such as `import "@picocss/pico/css/pico.classless.min.css"` in `app/layout.tsx` should resolve, per the Next "External stylesheets" rule above. I did not build it. [unverified]
- **Theming.** "All CSS variables are prefixed with `pico-`". You can set them on `:root` globally or on any selector locally. Light theme: `[data-theme="light"], :root:not([data-theme="dark"])`. Dark theme is defined twice: in `@media (prefers-color-scheme: dark)` on `:root:not([data-theme])`, and on `[data-theme="dark"]`. Example: `--pico-primary: #bd3c13`. [direct] [Pico: CSS variables](https://picocss.com/docs/css-variables)
- **Dialog.**
  - "Modals are built with `<dialog>` as a wrapper and `<article>` for the modal content." "Pico does not include JavaScript code." The scroll-lock classes `.modal-is-open`/`-opening`/`-closing` "are not available in the class-less version". [direct] [Pico: Modal](https://picocss.com/docs/modal)
  - The classless CSS has `dialog { display:flex; position:fixed; inset 0; … background-color: var(--pico-modal-overlay-background-color) }` and `dialog > article { width:100%; max-height: calc(100vh - …); overflow:auto }`, with max-width 510px/700px at breakpoints. [direct, via extraction] [pico.classless.css 2.1.1](https://cdn.jsdelivr.net/npm/@picocss/pico@2.1.1/css/pico.classless.css)
- **Conflicts with the board DOM** (all from the same classless CSS file, [direct, via extraction]):
  - `button, [type=submit], [type=reset], [type=button], [role=button] { padding: …; border: var(--pico-border-width) solid …; border-radius: …; background-color: …; font-size: 1rem }`. `board-rendering.md` makes board spaces `<button>`s, so every space would get padding, border and background unless the board resets them.
  - `button[type=submit], input…, select, textarea { width: 100% }`.
  - `img { max-width: 100%; height: auto }` and `:where(svg:not([fill])) { fill: currentColor }`. Also `svg:not(:root), svg:not(:host) { overflow: hidden }`, which clips SVG art that draws outside its viewBox.
  - Button focus is `box-shadow`, not outline. Box-shadow is clipped by `clip-path` (see Q2), so Pico's focus ring vanishes on hex buttons.
  - The file uses `:where()` in places but **no `@layer`**.
- **Pico together with Tailwind.** Tailwind 4 puts Preflight in the `base` layer and utilities in `utilities`. [direct] [Tailwind: Preflight](https://tailwindcss.com/docs/preflight). CSS Cascade 5: "any declaration not assigned to an explicit layer is added to an implicit final layer", and for normal rules "the declaration whose cascade layer is last wins". [direct] [CSS Cascade 5](https://www.w3.org/TR/css-cascade-5/)
  - [inference] An unlayered Pico would beat every Tailwind utility on the same element. If both are used, import Pico into a layer (`@import "…pico…css" layer(base)`). Whether Tailwind's Turbopack loader resolves that package path is [unverified].
- Pico's own README admits "this minimal CSS framework requires SCSS or CSS knowledge to build large projects". [direct] [GitHub picocss/pico](https://github.com/picocss/pico)

**Other classless frameworks (brief)**

- **Simple.css** (`simpledotcss` 2.3.10, published 2026-12-27, MIT). `simple.min.css` is 10,106 B. [direct] [npm](https://registry.npmjs.org/simpledotcss), [jsDelivr](https://data.jsdelivr.com/v1/package/npm/simpledotcss@2.3.10/flat)
  - It makes `body { display:grid; grid-template-columns: 1fr min(45rem, 90%) 1fr }` with `body > * { grid-column: 2 }`, so every top-level child goes into a 45rem column. It styles `button` with `background-color: var(--accent)` and `padding: 0.5em`, and `dialog` with `max-width: 40rem`. [direct, via extraction] [simple.css](https://cdn.jsdelivr.net/npm/simpledotcss@2.3.10/simple.css)
  - [inference] The body grid fights a full-width game page.
- **Water.css** (2.1.1, last published 2021-08-11, MIT). `water.min.css` is 22,668 B and the light/dark builds are about 10 KB each. [direct] [npm](https://registry.npmjs.org/water.css), [jsDelivr](https://data.jsdelivr.com/v1/package/npm/water.css@2.1.1/flat). No release in over 5 years. [interp]
- **MVP.css** (1.18.0, published 2026-09-14, MIT, "A minimalist stylesheet for HTML elements"). `mvp.css` is 10,264 B. [direct] [npm](https://registry.npmjs.org/mvp.css), [jsDelivr](https://data.jsdelivr.com/v1/package/npm/mvp.css@1.18.0/flat). I did not read its rules. [unverified]

### Tokens only: Open Props

- Open Props 1.7.23 (MIT) offers "Supercharged CSS variables" through `@import "open-props/style"` or single packs (`open-props/sizes`, `open-props/easings`, colors…), plus an optional `open-props/normalize`.
  - It claims "4.0kB" for library bundles "after Brotli compression", and individual packs of roughly 0.05–1.4 kB. `postcss-jit-props` can "Only ship the props you use". [direct] [open-props.style](https://open-props.style/), [npm](https://registry.npmjs.org/open-props/latest)
- [inference] It only adds value if you want a ready-made scale. For a handful of chrome screens, ten hand-written custom properties in `globals.css` do the same job.

### Zero-runtime CSS-in-JS

- **The Next docs on CSS-in-JS in `app`.** "Using CSS-in-JS with newer React features like Server Components and Streaming requires library authors to support the latest version of React". The listed libraries "are supported in Client Components", among them `pandacss`, `stylex`, `vanilla-extract`, `styled-components` and `styled-jsx`. `emotion` is "currently working on support". [direct] (`docs/app/guides/css-in-js.md`)
  - Runtime libraries need a style registry, `useServerInsertedHTML`, and a `'use client'` registry wrapper in the root layout. styled-components also needs `compiler: { styledComponents: true }`. [direct] (same file)
- **vanilla-extract.** `@vanilla-extract/next-plugin`. "Only Next.js >= 16 is currently supported. Both Webpack and Turbopack are supported, but Turbopack support is currently experimental", enabled through `unstable_turbopack: { mode: 'auto' }`. [direct] [vanilla-extract: Next.js](https://vanilla-extract.style/documentation/integrations/next/)
- **Panda CSS.** "build time, type safe, and scalable CSS-in-JS" — "extract them at build time". [direct] [Panda README](https://raw.githubusercontent.com/chakra-ui/panda/main/README.md)
  - Setup: `@pandacss/dev`, `panda init --postcss` (writes a `postcss.config.js` with `@pandacss/dev/postcss`), a `"prepare": "panda codegen"` script, and a generated `styled-system/` folder. [direct] [Panda Next.js docs (source)](https://raw.githubusercontent.com/chakra-ui/panda/main/website/content/docs/installation/nextjs.mdx)
  - The docs say nothing about Turbopack. [inference] It should work through the PostCSS support that Turbopack advertises. [unverified]
- **StyleX.** `@stylexjs/postcss-plugin`, configured in `postcss.config.js`. "Wrap your Next.js config with `withStylex` … with webpack or Turbopack (Next.js 15.3 or later)". It also needs an `@stylex` directive in the root CSS. [direct] [StyleX: Next.js](https://stylexjs.com/docs/learn/installation/nextjs)
- [inference] All three add a compiler plugin, generated files or config to save writing plain CSS. With little chrome UI and a board styled mostly by inline `left/top/transform`, none of them pays for itself.
- **UnoCSS.** Not researched. It is another atomic-utility engine, so for this app it adds nothing Tailwind 4 lacks. [inference]

### Comparison for this project

| Option | New deps | Styles board `<button>`/`img` for you? | Maintenance | Migration from today |
|---|---|---|---|---|
| Keep Tailwind 4 + CSS Modules for the board | 0 | Preflight resets only | Active | None |
| CSS Modules + pasted reset + tokens in `globals.css` | 0 | No (you own it) | n/a | 5 files + lockfile (below) |
| Pico classless / conditional | 1 | Yes: padding, border and background on every button (conflict) | **Archived** | Same as above, plus resets for board buttons |
| Simple.css / MVP.css | 1 | Yes; Simple.css also changes the body layout | Active | Same as above |
| Open Props | 1 | No (tokens) | Active | Same as row 2 |
| vanilla-extract / Panda / StyleX | 2–3 + config | No | Active; vanilla-extract on Turbopack is experimental | Rewrite every class into TS style objects, plus plugin config |

### Migration cost: removing Tailwind

From reading the files (not executed):
1. `web/package.json`: remove `tailwindcss` and `@tailwindcss/turbopack`. Run `pnpm install` at the root, which changes `pnpm-lock.yaml`.
2. `web/next.config.ts`: delete the `turbopack.rules["*.css"]` block. Lightning CSS then handles CSS on its own.
3. `web/app/globals.css`:
   - Replace `@import "tailwindcss"` and `@theme inline` with the reset and plain custom properties.
   - Keep `--font-geist-sans`/`--font-geist-mono` from `next/font` and set `font-family: var(--font-geist-sans)` on `body`. Today `body` falls back to Arial.
4. `web/app/layout.tsx`: replace `h-full antialiased` and `min-h-full flex flex-col` with `globals.css` rules on `html`/`body`.
5. `web/app/page.tsx`: this is the create-next-app template, which will be replaced anyway. Rewrite it with a CSS Module or delete its classes.
6. No `postcss.config.*` exists, so there is nothing to remove there.

[inference] This is about an hour of work while the app is template-only. It costs more after real screens are written with utilities. Keeping Tailwind costs zero.

## Q2. Non-rectangular hit areas

### What the specs say

- **`clip-path` restricts hit testing.** "By default, pointer-events must not be dispatched on the clipped-out (non-visible) regions of a shape. For example, an element with a dimension of 10px to 10px which is clipped to a circle with a radius of 5px will not receive click events outside the clipping region." [direct] [CSS Masking 1 §5](https://www.w3.org/TR/css-masking-1/)
  - In the same section: "A clipping path affects the rendering of an element. It does not affect the element's inherent geometry." [direct] (same)
  - SVG 2 agrees: "A clip path is a geometric boundary … pointer events must be captured normally over the rendered areas of a clipped element, but must not be captured over the clipped areas". [direct] [SVG 2: Interactivity](https://www.w3.org/TR/SVG2/interact.html)
- **`clip-path` also clips the outline.** "This includes any content, background, borders, text decoration, outline and visible scrolling mechanism of the element to which the clipping path is applied, and those of its descendants." [direct] [CSS Masking 1 §5](https://www.w3.org/TR/css-masking-1/)
  - Modern Web Guidance also says `clip-path` "cuts off borders, shadows, and outlines". [direct] [Modern Web Guidance: element-shape](https://raw.githubusercontent.com/GoogleChrome/modern-web-guidance/main/skills/modern-web-guidance/guides/visual-design/element-shape.md)
- **Masks do not restrict hit testing.** "The mask-image property has no effect on the geometry or hit-testing of any element's CSS boxes" (§7.10), and the same holds for `mask-border-source` (§8.8). [direct] [CSS Masking 1](https://www.w3.org/TR/css-masking-1/)
  - SVG 2: "for elements with a mask applied, pointer events must still be captured even in areas where the mask goes to zero opacity. If an author wishes to achieve an effect where the transparent parts of a mask allow pointer events to pass to an element below, a combination of masking and clipping may be used." [direct] [SVG 2: Interactivity](https://www.w3.org/TR/SVG2/interact.html)
  - It adds: "The filter property has no effect on pointer events processing." [direct] (same)
- **`border-radius` restricts hit testing.** "other effects that clip painting or event handling to the border, padding, or content edge must clip to their respective curves. For example, … pointer events to the curved border edge". A note follows: "As border-radius reduces the interactive area of an element authors should make sure the remaining interactive area conforms to recommended minima". [direct] [CSS Backgrounds 3, Corner Clipping](https://www.w3.org/TR/css-backgrounds-3/)
- **`corner-shape` / `border-shape`.**
  - CSS Borders 4: "elements are still clipped by the shaped border as normal" (corner-shape). The inner `border-shape` "clips the overflow content … in the same manner as border-radius", but "border-shape does not affect geometry or layout … The shaped border is purely a visual effect". The spec lists a WPT test file `corner-shape-hittest.html` but has no hit-testing prose. [direct] [CSS Borders 4 (ED)](https://drafts.csswg.org/css-borders-4/)
  - [interp] `corner-shape` inherits border-radius's pointer-event clipping. Whether `border-shape` clips hits is unclear.
  - Support: `corner-shape` is `limited` (Chrome/Edge 139, Safari 27.3, no Firefox) [direct] [webstatus corner-shape](https://api.webstatus.dev/v1/features/corner-shape). `border-shape` is `limited` (Chrome/Edge 147 only) [direct] [webstatus border-shape](https://api.webstatus.dev/v1/features/border-shape).
  - Modern Web Guidance prefers them because, "Unlike clip-path … all three [borders, shadows and outlines] follow the shape". Its fallback for `clip-path` is to "use a focus indicator that is drawn inside the shape (e.g. a negative `outline-offset`)". [direct] [Modern Web Guidance: element-shape](https://raw.githubusercontent.com/GoogleChrome/modern-web-guidance/main/skills/modern-web-guidance/guides/visual-design/element-shape.md)
- **Transforms.** `elementFromPoint` returns the box "that would be a target for hit testing at coordinates x,y, when applying the transforms that apply to the descendants of the viewport". [direct] [CSSOM View](https://drafts.csswg.org/cssom-view/). "Transforms affect the client rectangles returned by … getClientRects() and getBoundingClientRect()". [direct] [CSS Transforms 1](https://www.w3.org/TR/css-transforms-1/). [interp] A rotated or scaled element is hit-tested in its transformed shape, so a board under `scale()` needs no correction.
- **`elementFromPoint` / `elementsFromPoint`.**
  - Both are defined in terms of "a target for hit testing". `elementsFromPoint` returns every such box "in paint order, starting with the topmost box". Elements can be excluded "by using the pointer-events CSS property". [direct] [CSSOM View](https://drafts.csswg.org/cssom-view/)
  - The spec also says "The specifics of hit testing are out of scope of this specification". [direct] (same)
  - [interp] Combined with CSS Masking's "must not be dispatched on the clipped-out regions", a clipped hex is not returned for points outside its polygon. The `elementsFromPoint` drop-target lookup in `drag-and-drop.md` therefore works on hex targets unchanged. I did not test this in browsers. [unverified]
- **SVG geometry hit testing.**
  - `pointer-events` values are `auto | bounding-box | visiblePainted | visibleFill | visibleStroke | visible | painted | fill | stroke | all | none`, and `auto` is "the same as for visiblePainted". [direct] [SVG 2 §15.6](https://www.w3.org/TR/SVG2/interact.html)
  - visiblePainted: hits when "over the interior (i.e., fill) of the element and the fill property has an actual value other than none or … over the perimeter (i.e., stroke) … and the stroke property is set to a value other than none". [direct] (same)
  - `fill`: hits over the interior and "The values of the fill and visibility properties do not affect event processing." `bounding-box`: hits "over the bounding box of the element". [direct] (same)
  - Hit testing depends on "the position of the pointer, the size and shape of the graphics element, and the computed value of the pointer-events property". "The values of properties opacity, fill-opacity, stroke-opacity, fill and stroke do not affect event processing." [direct] (same)
  - [interp] `fill="transparent"` (or `fill-opacity="0"`) is clickable under the default, because it is not `none`. `fill="none"` is not clickable unless you set `pointer-events="fill"` or `"all"`.
- **Raster images hit-test as rectangles.**
  - SVG 2: "For raster images, hit-testing is performed on a whole-image basis (i.e., the rectangular area for the image is the determinant for whether the image receives the event)". [direct] [SVG 2](https://www.w3.org/TR/SVG2/interact.html)
  - For HTML `<img>` I found no spec text either way. CSSOM View leaves hit testing undefined. [inference] An `<img>` is hit-tested as its box, and transparent PNG pixels still take clicks. No CSS property switches on alpha hit testing.
- **`shape-outside` does not change hits.** It "uses shape values to define the float area for a float" and applies to "floats and initial letter boxes". "the actual box model does not change." [direct] [CSS Shapes 1](https://www.w3.org/TR/css-shapes-1/). [interp] It only changes how text wraps.
- **Image maps (`<map>`/`<area shape="poly">`).**
  - "Each pair of integers must represent a coordinate given as the distances from the left and the top of the image in CSS pixels". "Pointing device interaction with an image associated with a set of layered shapes … must result in the relevant user interaction events being first fired to the top-most shape covering the point". [direct] [WHATWG image maps](https://html.spec.whatwg.org/multipage/image-maps.html)
  - "For historical reasons, the coordinates must be interpreted relative to the *displayed* image after any stretching caused by the CSS 'width' and 'height' properties … transforms applied using CSS or SVG do not affect the coordinates." [direct] (same)
  - [interp] Coordinates do not follow CSS `width` resizing. They do survive a `transform: scale()` board.
  - [inference] `<area>` cannot be styled, so there is no hover or legal-move highlight. Not recommended.
- **Canvas alternative.** `isPointInPath` was already covered in `board-rendering.md`. It is manual hit testing with no native focus.
  - Red Blob Games gives the math for one delegated listener. `layout_pointy = Orientation(sqrt(3), sqrt(3)/2, 0, 3/2, sqrt(3)/3, -1/3, 0, 2/3, 0.5)`, and `pixel_to_hex_fractional` computes `q = b0*x + b1*y; r = b2*x + b3*y` after subtracting the origin and dividing by size. [direct] [Red Blob: implementation](https://www.redblobgames.com/grids/hexagons/implementation.html)
  - The result is then rounded with `cube_round`, which "take[s] float coordinates". [direct] [Red Blob: Hexagonal Grids](https://www.redblobgames.com/grids/hexagons/) (page dated "Mar 2013 – Apr 2026")
- **Why the rectangle matters on a hex board.** From `layout_pointy` (f0 = √3, f3 = 3/2), a pointy hex is √3·size wide and 2·size tall, and rows sit 1.5·size apart. [interp]
  - [inference] Each row's bounding boxes overlap the next row's by 25% of hex height. Plain rectangular buttons would steal clicks from their neighbours. Clipping removes the overlap.
- **Baseline status.**
  - `clip-path`: `widely`, low 2021-01-21, high 2023-07-21. [direct] [webstatus clip-path](https://api.webstatus.dev/v1/features/clip-path)
  - `shape()`: `newly`, low 2026-02-24. [direct] [webstatus shape-function](https://api.webstatus.dev/v1/features/shape-function)
  - Masks: `widely`, low 2023-12-07. [direct] [webstatus masks](https://api.webstatus.dev/v1/features/masks)
  - [inference] `polygon()` covers hexagons; `shape()` is only needed for curves, which `polygon()` cannot draw.

### Keyboard and accessibility

- A clipped `<button>` keeps its semantics, tab order and Enter/Space activation. Clipping "affects the rendering" and "does not affect the element's inherent geometry". [direct] [CSS Masking 1](https://www.w3.org/TR/css-masking-1/). [inference] The accessibility tree is untouched.
- **The focus ring is lost.**
  - `outline` is clipped (spec above), and Pico's `box-shadow` focus ring would be too. [direct, spec]
  - WCAG 2.2 SC 2.4.7: "Any keyboard operable user interface has a mode of operation where the keyboard focus indicator is visible." [direct] [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
  - Workarounds:
    - **(a) Fill or tint the hex** on `:focus-visible`. This is simplest and is drawn inside the shape. [inference]
    - **(b) Negative `outline-offset`**, as Modern Web Guidance suggests. [direct]. [inference] On a hexagon the inset rectangle is only partly visible.
    - **(c) A wrapper with `filter: drop-shadow()`**, because "first any filter effect is applied, then any clipping, masking and opacity" [direct] [Filter Effects 1](https://www.w3.org/TR/filter-effects-1/). [inference] A drop-shadow on the button itself gets clipped. On a parent, `:has(> :focus-visible)`, it traces the hexagon. That costs one extra element per hex.
    - **(d) Progressive `corner-shape: bevel`** with `border-radius: 50% / 25%`. [inference] This gives a geometrically exact pointy hexagon whose outline follows the shape in Chrome and Safari. Firefox keeps the `clip-path` fallback.
- **Target size.** SC 2.5.8: "at least 24 by 24 CSS pixels", with a spacing exception. [direct] [WCAG 2.2](https://www.w3.org/TR/WCAG22/). [inference] Check hex size at the smallest board zoom.
- **SVG-shape alternative.** `<polygon tabindex="0" role="button" aria-label>` needs hand-written key handlers. I did not verify how browsers draw focus on SVG shapes. [unverified]

### Recommendation for a hex board

Use one absolutely positioned `<button>` per hex with a pointy-top `clip-path: polygon()`, placed by hex-to-pixel math. Mark legal targets with a class. For focus and hover, fill the hex, because the outline is clipped. This keeps the plain-DOM, `<button>`-per-space model from `board-rendering.md`, gives native keyboard and screen-reader support, and lets `elementsFromPoint` drag hit tests just work.

Use an inline SVG `<polygon>` overlay only if hexes need strokes or irregular shapes drawn anyway. Use a delegated listener with Red Blob math only if there are thousands of hexes; keyboard access would then need a separate roving-focus model. [inference]

```css
/* HexSpace.module.css */
.hex {
  position: absolute;
  padding: 0;
  border: 0;
  background: transparent;
  clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
  cursor: pointer;
}
.legal { background: rgb(255 215 0 / 0.35); }
.hex:hover { background: rgb(255 215 0 / 0.55); }
/* outline is clipped by clip-path, so the fill is the focus indicator */
.hex:focus-visible { outline: none; background: rgb(0 110 255 / 0.55); }
```

```tsx
import styles from "./HexSpace.module.css";

const SQRT3 = Math.sqrt(3);

export function HexSpace({ q, r, size, label, legal, onSelect }: {
  q: number; r: number; size: number; label: string; legal: boolean; onSelect: () => void;
}) {
  const cx = size * (SQRT3 * q + (SQRT3 / 2) * r);
  const cy = size * 1.5 * r;
  const w = SQRT3 * size;
  return (
    <button
      type="button"
      aria-label={label}
      className={legal ? `${styles.hex} ${styles.legal}` : styles.hex}
      style={{ left: cx - w / 2, top: cy - size, width: w, height: 2 * size }}
      onClick={onSelect}
    />
  );
}
```

The polygon percentages follow from pointy-top corners at 30° + 60°·i (Red Blob's `start_angle 0.5`). [interp] Inside a box √3·size × 2·size, the side vertices sit at 25% and 75% of the height. Add the board origin offset to `cx`/`cy` if hex (0,0) is not at the board's top-left.

### Modern Web Guidance

- The task asked me to run `npx -y modern-web-guidance@latest search …`. This session had no shell tool, so I could not.
  - Instead I read the published guides on GitHub `main` (npm `modern-web-guidance` 1.0.5, homepage developer.chrome.com/docs/modern-web-guidance). [direct] [npm](https://registry.npmjs.org/modern-web-guidance/latest), [source repo](https://github.com/GoogleChrome/modern-web-guidance-src)
  - I did not confirm that `main` matches skill version `2026_12_03-43a3eefc`. [unverified]
- **element-shape** ("Non-rectangular element shapes"):
  - It prefers `corner-shape` over `border-shape` when either works.
  - It falls back to `clip-path` inside `@supports not (border-shape: circle(50%))`, with the shape in one custom property.
  - In the fallback, "Focus outlines are cut off as well, so use a focus indicator that is drawn inside the shape". It also notes that "Anything that overflows the shape is clipped, including absolutely positioned descendants such as badges".
  - A protrusion outside the box "would also not be clickable".

  [direct] [element-shape.md](https://raw.githubusercontent.com/GoogleChrome/modern-web-guidance/main/skills/modern-web-guidance/guides/visual-design/element-shape.md). [inference] The overflow note matters if pieces or badges are rendered *inside* a hex button. Keep pieces in the flat list (`board-rendering.md`), not as children of spaces.
- **complex-shapes** recommends `mask-image` for free-form shapes. [direct] [complex-shapes.md](https://raw.githubusercontent.com/GoogleChrome/modern-web-guidance/main/skills/modern-web-guidance/guides/visual-design/complex-shapes.md). Masks do not change hit testing (CSS Masking §7.10), so that guide is about visuals only. For clickable shapes, use `clip-path` (or mask + clip together, as SVG 2 suggests).

## Recommendation (both questions)

1. **Keep Tailwind 4 for chrome UI** (lobby, forms, dialogs). It is installed and wired. The Next docs recommend it, it emits only used classes ("generating all of the necessary CSS based on the classes you've actually used" [direct] [Tailwind: detecting classes](https://tailwindcss.com/docs/detecting-classes-in-source-files)), and Preflight already resets buttons and images for the board.
2. **Write the board in CSS Modules** (`Board.module.css`, `HexSpace.module.css`), with positions in inline `style`. CSS Modules and Tailwind coexist with no config. [direct] (`docs/app/getting-started/css.md`)
3. **If the user still wants Tailwind gone**, use CSS Modules + Josh Comeau's reset + about 10 custom properties in `globals.css`, with zero dependencies. Edit the 5 files listed above.
   - Use a native `<dialog>` with `showModal()` for dialogs.
   - Do not adopt Pico: it is archived, about 71 KB minified, and styles every board `<button>`.
   - If a classless look is wanted for the lobby only, Pico's `.conditional` build inside a `.pico` wrapper is the only Pico variant that leaves the board alone, and it is still frozen at 2.1.1.
4. **Skip zero-runtime CSS-in-JS** (extra compiler and config; vanilla-extract's Turbopack mode is experimental) and runtime CSS-in-JS (client-only plus a registry).
5. **Hex spaces:** `<button>` + `clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)`, with a fill-based focus indicator. Add `corner-shape: bevel` later behind `@supports` if a real outline ring is wanted.

## Open questions

- Is there a concrete hex game? Square or area maps need none of Q2: rectangles, or `border-radius` for round spaces.
- Does the board art already draw the hexes (overlay buttons stay transparent), or must the client draw tiles (art goes in the button background, and highlights need care)?
- Has any non-template code in `web/` already been written with Tailwind classes? I could not grep, and that changes the migration cost.
- Does the user object to Tailwind's markup style, or to its size or dependencies? The answer decides between keeping it and plain CSS Modules.
- Browser behaviour still to test on the real board: `elementsFromPoint` and clicks on clipped buttons inside a `transform: scale()` board, in Firefox and Safari.

## Contradictions

- **Pico status.** picocss.com still reads like an active product. The GitHub README says "no longer maintained" and archived. npm's last publish was 2025-03-15.
- **`corner-shape` support.** Modern Web Guidance says Chrome/Edge 139 only (Aug 2025). webstatus.dev also lists Safari 27.3. The guide is probably older than the Safari release. [interp]
- **SVG 2 wording.** "fill and stroke do not affect event processing" sits beside a visiblePainted definition that depends on `fill` being `none`. [interp] The sentence means paint colour and opacity do not matter, only `none` versus not-none.
- **Masks for shapes.** The Modern Web Guidance complex-shapes guide recommends `mask-image` for free-form shapes. CSS Masking and SVG 2 say masks do not affect hit testing. Both are right, about visuals versus interaction.
- **Next.js docs.** They recommend Tailwind "for most styling needs", while this task explores dropping it. That is not a contradiction, only context for the recommendation.

## Missing evidence

- The `npx modern-web-guidance` searches were not run (no shell). I used the guides from GitHub `main` instead.
- Gzip or brotli sizes of Pico, Simple.css and MVP.css, and the size of the app's current Tailwind output (needs `next build`).
- Whether Turbopack, with or without the Tailwind loader, resolves `@import "@picocss/pico/css/…" layer(base)`.
- Browser verification of `elementsFromPoint` and `clip-path` hit testing, and of `corner-shape` hit testing. The spec has only a WPT file name.
- Panda CSS on Turbopack: its docs are silent. This is inferred from Turbopack's PostCSS support.
- MVP.css rules, and whether Water.css is abandoned (no releases since 2021).
- Focus rendering of SVG shapes with `tabindex`.

## Sources

**Kept**
- Next.js 16.5.3 bundled docs: `web/node_modules/next/dist/docs/app/getting-started/css.md`, `app/guides/css-in-js.md`, `app/guides/sass.md`, `app/api-reference/turbopack.md`, `architecture/supported-browsers.md`. These are the primary source for this Next version.
- Project files: `web/package.json`, `web/next.config.ts`, `web/app/globals.css`, `web/app/layout.tsx`, `web/app/page.tsx`. They show the current setup.
- Specs: [CSS Masking 1](https://www.w3.org/TR/css-masking-1/), [CSS Backgrounds 3](https://www.w3.org/TR/css-backgrounds-3/), [CSS Borders 4 ED](https://drafts.csswg.org/css-borders-4/), [CSS Shapes 1](https://www.w3.org/TR/css-shapes-1/), [CSS Transforms 1](https://www.w3.org/TR/css-transforms-1/), [CSSOM View ED](https://drafts.csswg.org/cssom-view/), [SVG 2 Interactivity](https://www.w3.org/TR/SVG2/interact.html), [Filter Effects 1](https://www.w3.org/TR/filter-effects-1/), [CSS Cascade 5](https://www.w3.org/TR/css-cascade-5/), [WHATWG image maps](https://html.spec.whatwg.org/multipage/image-maps.html), [WCAG 2.2](https://www.w3.org/TR/WCAG22/). Normative answers for Q2.
- Baseline data: webstatus.dev API for [nesting](https://api.webstatus.dev/v1/features/nesting), [cascade-layers](https://api.webstatus.dev/v1/features/cascade-layers), [custom-properties](https://api.webstatus.dev/v1/features/custom-properties), [clip-path](https://api.webstatus.dev/v1/features/clip-path), [shape-function](https://api.webstatus.dev/v1/features/shape-function), [masks](https://api.webstatus.dev/v1/features/masks), [corner-shape](https://api.webstatus.dev/v1/features/corner-shape), [border-shape](https://api.webstatus.dev/v1/features/border-shape). Used because the MDN Baseline banners did not extract.
- Pico: [GitHub README](https://github.com/picocss/pico) (archived notice), [classless](https://picocss.com/docs/classless), [conditional](https://picocss.com/docs/conditional), [CSS variables](https://picocss.com/docs/css-variables), [modal](https://picocss.com/docs/modal), [npm](https://registry.npmjs.org/@picocss/pico), [jsDelivr file list](https://data.jsdelivr.com/v1/package/npm/@picocss/pico@2.1.1/flat), [pico.classless.css source](https://cdn.jsdelivr.net/npm/@picocss/pico@2.1.1/css/pico.classless.css).
- Other CSS: [Simple.css source](https://cdn.jsdelivr.net/npm/simpledotcss@2.3.10/simple.css) and npm/jsDelivr pages for simpledotcss, water.css and mvp.css; [Open Props](https://open-props.style/); [modern-normalize](https://github.com/sindresorhus/modern-normalize); [Josh Comeau reset](https://www.joshwcomeau.com/css/custom-css-reset/); [Andy Bell reset](https://piccalil.li/blog/a-more-modern-css-reset/); [Tailwind Preflight](https://tailwindcss.com/docs/preflight); [Tailwind detecting classes](https://tailwindcss.com/docs/detecting-classes-in-source-files).
- CSS-in-JS: [vanilla-extract Next](https://vanilla-extract.style/documentation/integrations/next/), [Panda README](https://raw.githubusercontent.com/chakra-ui/panda/main/README.md), [Panda Next.js doc source](https://raw.githubusercontent.com/chakra-ui/panda/main/website/content/docs/installation/nextjs.mdx), [StyleX Next.js](https://stylexjs.com/docs/learn/installation/nextjs).
- Hex math: [Red Blob hexagons](https://www.redblobgames.com/grids/hexagons/), [Red Blob implementation](https://www.redblobgames.com/grids/hexagons/implementation.html).
- Modern Web Guidance: [element-shape](https://raw.githubusercontent.com/GoogleChrome/modern-web-guidance/main/skills/modern-web-guidance/guides/visual-design/element-shape.md), [complex-shapes](https://raw.githubusercontent.com/GoogleChrome/modern-web-guidance/main/skills/modern-web-guidance/guides/visual-design/complex-shapes.md), [source repo](https://github.com/GoogleChrome/modern-web-guidance-src).

**Rejected or deprioritized**
- MDN CSS nesting and `@layer` pages: the extraction lacked the Baseline banners, so I used webstatus.dev instead.
- The Panda docs website: JS-rendered ("Loading…"), so I used the GitHub MDX source.
- drafts.fxtf.org/css-masking: 404 to the fetcher, so I used the W3C TR version.
- The Red Blob main page's interactive spacing and pixel-to-hex sections came back empty, so I used the implementation page.
- UnoCSS and Emotion: not researched beyond the Next docs list. They add nothing for this app. [inference]
- Third-party "classless CSS comparison" blogs: not primary.

## Method note

There was no shell, so I read the Next docs and project files directly and could not grep, build or run `npx`. Most web pages went through the fetch tool's "answer" extraction mode. I checked these against stored raw text with exact-match search:
- the CSS Masking clip-path and mask sentences;
- the CSS Backgrounds corner-clipping sentence;
- the SVG 2 clip and mask paragraph;
- the Pico "no longer maintained" notice;
- the Modern Web Guidance fallback bullets.

Other quotes are faithful to the extracted text but were not character-checked.
