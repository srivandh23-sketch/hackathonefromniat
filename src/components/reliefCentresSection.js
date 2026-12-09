import { escapeHtml } from '../utils/validation.js';
import { icon } from './icons.js';

/**
 * Renders the Relief Centre Management card.
 * Enforces privacy rule: capacity is displayed only for verified centres.
 */
export function renderReliefCentresSection(state, title, canManageCentres) {
  return `
    <div class="card mb-md">
      <div class="card-header">
        <div>
          <h3 class="card-title">${icon('building', 16)} ${escapeHtml(title)}</h3>
          <p class="card-subtitle">Verified centres show public address, facilities, accessibility, and capacity. Unverified capacity remains hidden.</p>
        </div>
        <span class="badge badge-palm">Coordinator Updates</span>
      </div>
      <div class="grid-2">
        ${state.reliefCentres.map((c) => {
          const statusBadge = c.status === 'Open' ? 'badge-palm' : c.status === 'Near Capacity' ? 'badge-turmeric' : 'badge-alert';
          return `
            <article class="card-sub">
              <div class="toolbar justify-between mb-xs">
                <strong>${escapeHtml(c.name)}</strong>
                <div class="toolbar">
                  <span class="badge ${c.verified ? 'badge-palm' : 'badge-turmeric'}">${c.verified ? 'Verified' : 'Unverified'}</span>
                  <span class="badge ${statusBadge}">${escapeHtml(c.status)}</span>
                </div>
              </div>
              <div class="agent-kv"><strong>Public Address:</strong> ${escapeHtml(c.publicAddress || c.area)}</div>
              <div class="agent-kv"><strong>Facilities:</strong> ${escapeHtml((c.facilities || []).join(', '))}</div>
              <div class="agent-kv"><strong>Accessibility:</strong> ${escapeHtml(c.accessibility || 'Standard entry')}</div>
              <div class="agent-kv mb-sm">
                <strong>Capacity:</strong> ${c.verified ? `${c.occupancy} / ${c.capacity} people` : 'Hidden until coordinator verification'} ·
                <strong>Updated:</strong> ${escapeHtml(c.updatedAt || 'Today')}
              </div>
              <div class="toolbar">
                <button type="button" class="btn btn-secondary btn-sm rc-cycle-status-btn" data-id="${escapeHtml(c.id)}" ${canManageCentres ? '' : 'disabled'}>Cycle Status</button>
                ${!c.verified ? `<button type="button" class="btn btn-accent btn-sm rc-verify-btn" data-id="${escapeHtml(c.id)}" ${canManageCentres ? '' : 'disabled'}>Verify Centre</button>` : ''}
              </div>
            </article>
          `;
        }).join('')}
      </div>
    </div>
  `;
}
