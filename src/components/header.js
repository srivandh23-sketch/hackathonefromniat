import { ROLES } from '../utils/permissions.js';
import { I18N } from '../utils/i18n.js';
import { escapeHtml } from '../utils/validation.js';
import { icon } from './icons.js';

/**
 * Top application bar with flat two-colour RLS WORKERS hexagon logo,
 * role switcher, bilingual EN/Tamil toggle, and notification feed trigger.
 */
export function renderHeader(container, state, handlers) {
  const dict = I18N[state.lang];
  const systemStatus = state.weather.isDemo ? dict.systemDemo : dict.systemLive;

  container.innerHTML = `
    <div class="header-inner">
      <div class="brand-group">
        <svg class="brand-logo" viewBox="0 0 64 64" role="img" aria-label="RLS WORKERS hexagon logo">
          <polygon points="32,4 58,18 58,46 32,60 6,46 6,18" fill="#FFFDF8" stroke="#B5472B" stroke-width="4" stroke-linejoin="round" />
          <text x="32" y="38" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="800" fill="#1C2226" letter-spacing="1">RLS</text>
          <polyline points="18,50 34,44 50,49" fill="none" stroke="#E3A72F" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <div>
          <h1 class="brand-title">RLS WORKERS</h1>
          <p class="brand-subtitle">${escapeHtml(dict.subtitle)}</p>
          <p class="brand-tagline">${escapeHtml(dict.tagline)}</p>
        </div>
      </div>

      <div class="header-controls">
        <span class="status-chip" title="${escapeHtml(state.firebaseStatus.message)}">
          <span class="status-dot ${state.firebaseStatus.mode === 'DEMO' ? 'demo' : ''}"></span>
          ${escapeHtml(systemStatus)}
        </span>

        <label for="header-role-select" class="sr-only">${escapeHtml(dict.activeRoleLabel)}</label>
        <select id="header-role-select" class="header-select" aria-label="${escapeHtml(dict.activeRoleLabel)}" ${state.firebaseStatus.configured ? 'disabled title="Role controlled by Firebase Auth token"' : ''}>
          ${ROLES.map((r) => `<option value="${r}" ${state.role === r ? 'selected' : ''}>${escapeHtml(dict.rolePrefix)}: ${r}</option>`).join('')}
        </select>

        <button id="header-lang-btn" type="button" class="header-btn" aria-label="Switch language between English and Tamil">
          ${icon('globe', 15)}
          <span>${state.lang === 'en' ? 'EN / தமிழ்' : 'தமிழ் / EN'}</span>
        </button>

        <button id="header-notif-btn" type="button" class="header-btn" title="View latest notification">
          ${icon('bell', 15)}
          <span class="notif-badge">${state.notifications.length}</span>
        </button>
      </div>
    </div>
  `;

  container.querySelector('#header-role-select').addEventListener('change', (e) => handlers.onRoleChange(e.target.value));
  container.querySelector('#header-lang-btn').addEventListener('click', handlers.onLangToggle);
  container.querySelector('#header-notif-btn').addEventListener('click', handlers.onNotifClick);
}
