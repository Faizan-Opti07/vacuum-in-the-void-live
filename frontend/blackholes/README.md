**1Black Holes**  
Standalone copies of the black hole visuals from the login page and the app. Open `index.html` in a browser. No build step or server is needed.  
  
|  |  |  |  
| - | - | - |  
| **Piece** |  **Where it appears in the app** |  **Files** |  
| Binary black hole canvas (main singularity + orbiting micro hole) |  Login page background |  `js/binary-blackhole.js` |  
| Vibrating brand icon |  Login panel lockup, app nav logo |  `.shiny-blackhole-*` in `css/blackholes.css`, click handler in `js/stage.js` |  
| Orbital stage with space station |  In-app views |  `.blackhole-stage` in `css/blackholes.css`, `js/stage.js` |  
| Mini HUD card |  Feed sidebar |  `.mini-blackhole-stage-wrapper` in `css/blackholes.css` |  
| Ambient viewport + focus mode |  In-app background |  `.ambient-singularity-viewport` in `css/blackholes.css`, `js/stage.js` |  
  
   
**Reuse**  
- Colours: include `css/themes.css` and set `data-theme="<id>"` on `<body>`. `js/themes.js` has a ready-made 10-theme switcher.  
- Canvas: put `<canvas id="blackhole-canvas">` inside a parent with a fixed height, then load `js/binary-blackhole.js`. Add `data-center-x="0.38"` to shift the hole left, as the login page does.  
- Load order: `themes.js`, then `binary-blackhole.js`, then `stage.js`.  
- `css/showcase.css` only styles the demo page. Components don't need it.  
The originals in `../css` and `../js` are unchanged.  
   
   
 addd a new theme name SAKURA theme make it good...  
