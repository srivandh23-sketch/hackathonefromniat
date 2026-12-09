import { I18N } from '../utils/i18n.js';
import { escapeHtml } from '../utils/validation.js';

/**
 * Application footer with official emergency guidance and prototype notice.
 */
export function renderFooter(container, state) {
  if (!container) return;
  const dict = I18N[state.lang];
  container.innerHTML = `
    <div>
      <strong>RLS WORKERS</strong> — ${escapeHtml(dict.subtitle)} · ${escapeHtml(dict.tagline)}
    </div>
    <div>
      ${escapeHtml(dict.emergencyDisclaimer)}
    </div>
  `;
}
