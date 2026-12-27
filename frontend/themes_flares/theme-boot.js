// Applies the stored Theme_Preference before the first paint (Req 7.4, 7.5, 7.6).
// Keep THEME_IDS in sync with themes_flares/theme/themes.js (checked by a unit test).
(function () {
  var THEME_IDS = ['solar-flare', 'black-hole', 'ice', 'aurora', 'light'];
  var KEY = 'fixflow.theme';
  var theme = null;
  try {
    var stored = window.localStorage.getItem(KEY);
    if (stored !== null) {
      if (THEME_IDS.indexOf(stored) !== -1) {
        theme = stored;
      } else {
        window.localStorage.removeItem(KEY);
      }
    }
  } catch (e) {
    // Storage unavailable (privacy mode): fall back to the media query.
  }
  // New visitors get Solar Flare; a saved valid preference wins.
  if (!theme) theme = 'solar-flare';
  document.documentElement.setAttribute('data-theme', theme);
})();
