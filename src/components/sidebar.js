import { I18N } from '../utils/i18n.js';
import { escapeHtml } from '../utils/validation.js';
import { icon } from './icons.js';
import { ORDER_STATUS } from '../services/orderService.js';

/**
 * Slim desktop left sidebar / mobile bottom tab bar with keyboard arrow support.
 */
export function renderSidebar(container, state, onTabChange) {
  const dict = I18N[state.lang];
  const pendingOrders = state.deliveryOrders.filter(
    (o) =>
      o.status !== ORDER_STATUS.DELIVERED &&
      o.status !== ORDER_STATUS.REJECTED &&
      o.status !== ORDER_STATUS.DECLINED
  ).length;

  const tabs = [
    { id: 'console', iconName: 'swarm', label: dict.navConsole },
    { id: 'map', iconName: 'map', label: dict.navMap },
    { id: 'orders', iconName: 'truck', label: dict.navOrders, badge: pendingOrders },
    { id: 'supplies', iconName: 'box', label: dict.navSupplies },
    { id: 'rbac', iconName: 'shield', label: dict.navRbac }
  ];

  container.innerHTML = `
    <div class="sidebar-section-label">${escapeHtml(dict.navGroupLabel)}</div>
    <div role="tablist" aria-label="Dashboard sections" style="display:contents;">
      ${tabs.map((t) => `
        <button
          id="nav-${t.id}"
          type="button"
          class="nav-item"
          role="tab"
          aria-selected="${state.activeTab === t.id}"
          aria-controls="tab-${t.id}"
          data-tab="${t.id}"
        >
          <span class="nav-item-label">${icon(t.iconName, 16)} <span>${escapeHtml(t.label)}</span></span>
          ${t.badge !== undefined ? `<span class="nav-pill">${t.badge}</span>` : ''}
        </button>
      `).join('')}
    </div>
    <div class="sidebar-footer">
      <strong>Mode:</strong> ${escapeHtml(state.firebaseStatus.mode)}<br/>
      <strong>Role:</strong> ${escapeHtml(state.role)}<br/>
      <span>${escapeHtml(dict.verifyAuthorities)}</span>
    </div>
  `;

  const buttons = Array.from(container.querySelectorAll('.nav-item'));
  buttons.forEach((btn, idx) => {
    btn.addEventListener('click', () => onTabChange(btn.dataset.tab));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        const next = buttons[(idx + 1) % buttons.length];
        next.focus();
        onTabChange(next.dataset.tab);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const prev = buttons[(idx - 1 + buttons.length) % buttons.length];
        prev.focus();
        onTabChange(prev.dataset.tab);
      }
    });
  });
}
