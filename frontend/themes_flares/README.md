# themes_flares

A self-contained React theme package: five themes (Solar Flare, Black Hole, Ice, Aurora, Light),
animated canvas backgrounds drawn by each theme's scene, theme-switch transitions, and interaction
effects (celebrate burst, swallow, freeze, sign-in warp). Copy this folder into any React + Vite
project and import it.

## Contents

| Path | What it is |
|---|---|
| `index.js` | Public entry point. Import everything from here. |
| `styles/themes.css` | Colour tokens for every theme (`:root[data-theme="<id>"]` blocks). |
| `theme-boot.js` | Tiny script that sets `data-theme` before the first paint (avoids a flash). |
| `theme/` | Theme list, preference storage, transition queue, `ThemeTransition` overlay. |
| `store/` | `ThemeProvider` / `useTheme` and the pure `themeReducer`. |
| `effects/` | `EffectsLayer` (background), `EffectsEngine`, the four scenes, `FxOverlay` hooks, `motion` presets, `BlackHoleHero`, warp-in, and hooks. |
| `effects/scenes/` | `blackHole.js`, `ice.js`, `aurora.js`, `solarFlare.js`, `util.js`. |
| `lib/` | `effectsGate`, `particleBudget`, `frameMeter`. |

## Themes

| Id | Name | Background scene | Switch transition |
|---|---|---|---|
| `solar-flare` (default) | Solar Flare | Sun with rays, prominences, flares, embers | flare burst |
| `black-hole` | Black Hole | Accretion disk, lensing ring, stars | suck-in |
| `ice` | Ice | Snowfall, crystals, sparkles, frost corners | freeze |
| `aurora` | Aurora | Drifting green, cyan, violet and pink ribbons | circular reveal |
| `light` | Light | None (static, high contrast) | circular reveal |

## Install in another project

1. Copy the `themes_flares/` folder into your project, for example `src/themes_flares/`.
2. Install the peer dependencies: `npm install motion react react-dom` (React 19 and motion 12 are tested).
3. Import the colour tokens once in your global CSS or entry file:

   ```js
   import './themes_flares/styles/themes.css';
   ```

4. Copy `theme-boot.js` into your static folder (for Vite, `public/theme-boot.js`) and load it in `index.html` before your app bundle, so the theme applies before the first paint:

   ```html
   <head>
     <script src="/theme-boot.js"></script>
   </head>
   ```

   `theme-boot.js` contains a copy of the theme ids. Keep it in sync with `theme/themes.js` when you add a theme.

## Use it

Wrap your app once. The order matches the FixFlow app:

```jsx
import {
  ThemeProvider,
  FxOverlayProvider,
  EffectsLayer,
  ThemeTransition,
  FxMotionProvider,
  useTheme,
  THEME_IDS,
} from './themes_flares/index.js';

export function Root({ children }) {
  return (
    <ThemeProvider>
      <FxOverlayProvider>
        <EffectsLayer />
        <ThemeTransition />
        {/* Required: the theme switch and swallow effects look up this id. */}
        <div id="ff-stage">
          <FxMotionProvider>{children}</FxMotionProvider>
        </div>
      </FxOverlayProvider>
    </ThemeProvider>
  );
}
```

Switch the theme from any component:

```jsx
function ThemeButtons() {
  const { themeId, selectTheme, reduceEffects, setReduceEffects } = useTheme();
  return (
    <>
      {THEME_IDS.map((id) => (
        <button key={id} aria-pressed={id === themeId} onClick={(e) => selectTheme(id, { x: e.clientX, y: e.clientY })}>
          {id}
        </button>
      ))}
      <label>
        <input type="checkbox" checked={reduceEffects} onChange={(e) => setReduceEffects(e.target.checked)} />
        Reduce effects
      </label>
    </>
  );
}
```

Interaction effects, used the same way as in FixFlow:

```jsx
const cardRef = useRef(null);
const celebrate = useCelebrate();                  // celebrate(element): burst at the element's centre
const swallow = useSwallow(cardRef);               // swallow(): shrink the element into a black hole
const { state, freeze, thaw } = useFreeze(cardRef); // freeze() / thaw(); render <FrostOverlay state={state} /> inside the element
const warpIn = useWarpIn();                        // warpIn(): sign-in reveal, do not await it
```

Use `BlackHoleHero` for a standalone full-size black hole, for example on a login page. It always draws the
black hole scene, whatever theme is active. Use `EffectsEngine` directly to run a scene on any canvas:

```js
import { EffectsEngine, createIceScene } from './themes_flares/index.js';

const engine = new EffectsEngine(canvasElement, { themeId: 'ice' });
engine.setTheme('ice', { c1: '#ffffff', c2: '#e0f7ff', c3: '#bae6fd', c4: '#0ea5e9' });
engine.setMode('animate');   // 'animate' | 'static' | 'paused'
// later: engine.destroy();
```

## Things the package expects in your app

These are fixed names in the code. Change them in the source if your project uses other names.

| Name | Where | Purpose |
|---|---|---|
| `#ff-stage` element | `theme/ThemeTransition.jsx`, `effects/FxOverlay.jsx` | Wrapper that the switch animation and swallow effect act on. |
| `localStorage['fixflow.theme']` | `theme/preference.js`, `theme-boot.js` | Saved theme id. |
| `localStorage['fixflow.reduceEffects']` | `store/ThemeProvider.jsx` | Saved "Reduce effects" setting. |
| `html[data-theme]`, `html[data-effects]` | written by `ThemeProvider` | Read by the CSS token blocks and effect styles. |
| `.ff-` class prefix and `--ff-` tokens | `styles/themes.css`, `effects/*.css` | Styling hooks. Your base styles should use the same tokens (`--ff-bg`, `--ff-text`, `--ff-surface`, ...). |
| `.ff-glass` | `effects/ice.css` | Ice adds a shimmer to elements with this class. Optional. |

The themes read the `--ff-*` tokens from `styles/themes.css`. Your base CSS can ignore the other tokens
if you do not use them.

## Accessibility and motion

- The system `prefers-reduced-motion` setting turns effects off. The "Reduce effects" setting does the same.
- Effects pause while the tab is hidden.
- `@supports` fallback: when `backdrop-filter` is not supported, glass surfaces use opaque colours.
- Each scene has a static frame (`drawStatic`) for reduced motion and for browsers without canvas.

## Tests

The package has no tests of its own. The FixFlow project tests it through `frontend/test/effects.test.js`,
`theme-audio.test.js`, `stores.test.jsx`, and `ui-kit.test.jsx`.

## Licence

Internal. Set the licence field in `package.json` before publishing.
