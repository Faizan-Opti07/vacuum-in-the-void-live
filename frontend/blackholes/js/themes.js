/**
 * Minimal cosmic theme switcher for the black hole showcase.
 * Uses the same storage key and 'voidThemeChanged' event as the main app,
 * so the canvas engine and the stage recolour instantly.
 */

const THEMES_CONFIG = [
  { id: 'grey',     name: 'Grey Black Hole',     accent: '#a5a5b8' },
  { id: 'crimson',  name: 'Red Crimson',         accent: '#f43f5e' },
  { id: 'lavender', name: 'Lavender Black Hole', accent: '#c084fc' },
  { id: 'white',    name: 'White',               accent: '#0284c7' },
  { id: 'orange',   name: 'Orange',              accent: '#f97316' },
  { id: 'green',    name: 'Green',               accent: '#10b981' },
  { id: 'aqua',     name: 'Aqua',                accent: '#06b6d4' },
  { id: 'gold',     name: 'Relativistic Gold',   accent: '#fbbf24' },
  { id: 'sapphire', name: 'Midnight Sapphire',   accent: '#3b82f6' },
  { id: 'cyber',    name: 'Cyber Neon',          accent: '#ec4899' }
];

const THEME_STORAGE_KEY = 'connecfriend_active_theme';

function getActiveTheme() {
  return localStorage.getItem(THEME_STORAGE_KEY) || 'grey';
}

function setActiveTheme(themeId) {
  const theme = THEMES_CONFIG.find(t => t.id === themeId) || THEMES_CONFIG[0];
  localStorage.setItem(THEME_STORAGE_KEY, theme.id);
  document.documentElement.setAttribute('data-theme', theme.id);
  document.body.setAttribute('data-theme', theme.id);

  document.querySelectorAll('.theme-dot').forEach(dot => {
    dot.classList.toggle('active', dot.dataset.themeId === theme.id);
  });
  const label = document.getElementById('active-theme-name');
  if (label) label.textContent = theme.name;

  window.dispatchEvent(new CustomEvent('voidThemeChanged', { detail: theme }));
}

function renderThemeSwitcher() {
  const host = document.getElementById('theme-switcher-mount');
  if (!host) return;
  host.innerHTML = `
    <div class="theme-switcher">
      <div class="theme-dots">
        ${THEMES_CONFIG.map(t => `
          <button type="button" class="theme-dot" data-theme-id="${t.id}"
                  style="background-color: ${t.accent};" title="${t.name}"
                  aria-label="${t.name}"></button>
        `).join('')}
      </div>
      <span id="active-theme-name" class="theme-name"></span>
    </div>
  `;
  host.querySelectorAll('.theme-dot').forEach(dot => {
    dot.addEventListener('click', () => setActiveTheme(dot.dataset.themeId));
  });
}

document.addEventListener('DOMContentLoaded', () => {
  renderThemeSwitcher();
  setActiveTheme(getActiveTheme());
});

window.setActiveTheme = setActiveTheme;
window.THEMES_CONFIG = THEMES_CONFIG;
