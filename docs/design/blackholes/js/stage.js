/**
 * VOIDLINK • ORBITAL STAGE, AMBIENT VIEWPORT & BRAND ICON CONTROLLER
 *
 * - Builds the illustrated black hole stage (accretion flow + orbiting station)
 * - Mounts the ambient viewport with focus mode and theme quickbar
 * - Wires the "pulse" click interaction on the shiny vibrating brand icon
 *
 * Public API:  window.renderSingularityStage(isCompact) -> HTML string
 */

(function () {
  'use strict';

  function createBlackHoleStageHTML(isCompact) {
    const stationClass = isCompact ? 'void-station void-station-app' : 'void-station void-station-entry';
    return `
      <div class="blackhole-stage" aria-label="Animated black hole illustration with orbiting satellite">
        <div class="star-drift star-drift-one"></div>
        <div class="star-drift star-drift-two"></div>
        <div class="orbit orbit-one"></div>
        <div class="orbit orbit-two"></div>
        <div class="accretion accretion-back"></div>
        <div class="event-horizon"><div class="horizon-core"></div></div>
        <div class="accretion accretion-front"></div>
        <div class="${stationClass}">
          <span class="station-orbit"></span>
          <span class="station-solar station-solar-a"></span>
          <span class="station-module station-module-a"></span>
          <span class="station-core"></span>
          <span class="station-module station-module-b"></span>
          <span class="station-solar station-solar-b"></span>
          <span class="station-light"></span>
        </div>
        <div class="hole-caption">
          <span>EVENT HORIZON</span><i></i><span>STATION ALPHA IN ORBIT</span>
        </div>
      </div>
    `;
  }

  function ensureAmbientSingularity() {
    if (document.getElementById('ambient-singularity-viewport')) return;

    const viewport = document.createElement('div');
    viewport.id = 'ambient-singularity-viewport';
    viewport.className = 'ambient-singularity-viewport';
    viewport.setAttribute('aria-hidden', 'true');

    const themes = window.THEMES_CONFIG || [];
    const themeDotsHtml = `
      <div class="horizon-theme-quickbar" onclick="event.stopPropagation()">
        <span class="horizon-theme-label">Horizon theme:</span>
        <div class="horizon-theme-dots">
          ${themes.map(t => `
            <button type="button" class="horizon-theme-dot"
                    style="background-color: ${t.accent};"
                    title="${t.name} Singularity"
                    onclick="window.setActiveTheme('${t.id}')"></button>
          `).join('')}
        </div>
      </div>
    `;

    viewport.innerHTML = createBlackHoleStageHTML(true) + themeDotsHtml;
    document.body.appendChild(viewport);
  }

  function bindSingularityControls() {
    const viewport = document.getElementById('ambient-singularity-viewport');
    if (!viewport) return;

    document
      .querySelectorAll('[data-toggle-singularity], #toggle-ambient-focus, #singularity-focus-toggle')
      .forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          viewport.classList.toggle('focused');
          btn.setAttribute('aria-pressed', viewport.classList.contains('focused') ? 'true' : 'false');
        });
      });

    // Click anywhere on the focused viewport to leave focus mode
    viewport.addEventListener('click', () => viewport.classList.remove('focused'));

    // Escape also closes it
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') viewport.classList.remove('focused');
    });
  }

  // Clicking the shiny brand icon makes it "pulse" for 0.9s
  function bindShinyBlackHoleInteractions() {
    document.querySelectorAll('.shiny-blackhole-vibrating, #login-brand-blackhole').forEach(el => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        const target = el.classList.contains('shiny-blackhole-vibrating')
          ? el
          : el.querySelector('.shiny-blackhole-vibrating');
        if (target) {
          target.classList.add('pulse-active');
          setTimeout(() => target.classList.remove('pulse-active'), 900);
        }
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    ensureAmbientSingularity();
    bindSingularityControls();
    bindShinyBlackHoleInteractions();
  });

  window.renderSingularityStage = createBlackHoleStageHTML;
})();
