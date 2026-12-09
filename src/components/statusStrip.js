import { icon } from './icons.js';
import { I18N } from '../utils/i18n.js';
import { escapeHtml } from '../utils/validation.js';
import { ORDER_STATUS } from '../services/orderService.js';

/**
 * Top operational status strip showing DEMO DATA label, weather risk level,
 * and plain specific counts for coordinator/volunteer attention.
 */
export function renderStatusStrip(container, state) {
  if (!container) return;
  const dict = I18N[state.lang];
  const risk = state.weather?.riskLevel || 'MODERATE';
  const riskClass = risk === 'HIGH' ? 'strip-pill-high' : risk === 'MODERATE' ? 'strip-pill-mod' : 'strip-pill-low';

  const waitingConfirm = state.deliveryOrders.filter((o) => o.status === ORDER_STATUS.PROPOSED).length;
  const waitingVol = state.deliveryOrders.filter((o) => o.status === ORDER_STATUS.CONFIRMED).length;
  const summaryText = state.lang === 'ta'
    ? `${state.requests.length} கோரிக்கைகள் • ${waitingConfirm} ஒருங்கிணைப்பாளர் ஒப்புதலுக்குக் காத்திருக்கின்றன`
    : `${state.requests.length} active requests • ${waitingConfirm} waiting for coordinator approval • ${waitingVol} waiting for volunteer acceptance`;

  container.innerHTML = `
    <div class="strip-group">
      <span class="strip-pill strip-pill-demo">${escapeHtml(dict.demoDataLabel)}</span>
      <span class="strip-pill ${riskClass}">
        ${icon('cloudRain', 13)}
        ${escapeHtml(dict.weatherRiskLabel)}: ${escapeHtml(risk)}
      </span>
      <span>${escapeHtml(summaryText)}</span>
    </div>
    <div class="strip-group">
      <span>${escapeHtml(dict.prototypeShort)}</span>
    </div>
  `;
}
