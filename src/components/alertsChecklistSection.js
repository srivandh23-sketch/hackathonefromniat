import { escapeHtml } from '../utils/validation.js';
import { CHECKLIST_TA } from '../utils/i18n.js';
import { icon } from './icons.js';

export const FIRESTORE_RULES_PREVIEW = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() { return request.auth != null; }
    function hasRole(r) { return isSignedIn() && request.auth.token.role == r; }
    function hasAnyRole(roles) { return isSignedIn() && request.auth.token.role in roles; }

    match /users/{userId} {
      allow read: if isSignedIn() && (request.auth.uid == userId || hasRole('Admin'));
      allow update: if isSignedIn() && request.auth.uid == userId
        && !request.resource.data.diff(resource.data).affectedKeys().hasAny(['role']);
      allow write: if hasRole('Admin');
    }

    match /supplies/{supplyId} {
      allow read: if true;
      allow create, update: if hasAnyRole(['Supplier', 'Coordinator', 'Admin'])
        && request.resource.data.totalStock >= 0
        && request.resource.data.reservedStock >= 0
        && request.resource.data.reservedStock <= request.resource.data.totalStock;
    }

    match /reliefCentres/{centreId} {
      allow read: if true;
      allow write: if hasAnyRole(['Coordinator', 'Admin']);
    }

    match /hazards/{hazardId} {
      allow read: if true;
      allow write: if hasAnyRole(['Coordinator', 'Admin']) && request.resource.data.radiusKm <= 15;
    }
  }
}`;

/**
 * Renders strictly separated Sample Official Notices vs Community Reports,
 * plus the Preparedness Checklist and Firestore Rules preview.
 */
export function renderAlertsAndChecklistSection(state, canVerify) {
  const checkedCount = state.checklist.filter((c) => c.checked).length;

  return `
    <div class="grid-2 mb-md">
      <div class="card alert-official">
        <div class="card-header">
          <div>
            <h3 class="card-title">${icon('alert', 16)} Official Notices (Sample Mode Only)</h3>
            <p class="card-subtitle">Clearly labelled sample records — never invented live alerts.</p>
          </div>
          <span class="badge badge-palm">SAMPLE ONLY</span>
        </div>
        <div class="stack-sm">
          ${state.alerts.map((a) => `
            <div class="card-sub">
              <div class="toolbar justify-between mb-xs">
                <strong>${escapeHtml(a.authority)}</strong>
                <span class="badge ${a.severity === 'HIGH' ? 'badge-alert' : a.severity === 'MODERATE' ? 'badge-turmeric' : 'badge-palm'}">${escapeHtml(a.severity)}</span>
              </div>
              <div class="agent-kv">${escapeHtml(a.message)}</div>
              <div class="card-subtitle">${escapeHtml(a.issuedAt)}</div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card alert-community">
        <div class="card-header">
          <div>
            <h3 class="card-title">${icon('flag', 16)} Community Reports (Separate Feed)</h3>
            <p class="card-subtitle">Unverified user observations kept strictly separate from sample official notices.</p>
          </div>
          <span class="badge badge-turmeric">COMMUNITY</span>
        </div>
        <div class="stack-sm mb-sm">
          ${state.communityReports.map((c) => `
            <div class="card-sub">
              <div class="toolbar justify-between mb-xs">
                <strong>${escapeHtml(c.area)}</strong>
                <span class="badge ${c.verified ? 'badge-palm' : 'badge-turmeric'}">${c.verified ? 'Verified' : 'Unverified'}</span>
              </div>
              <div class="agent-kv mb-xs">${escapeHtml(c.text)}</div>
              <div class="toolbar justify-between">
                <span class="card-subtitle">${escapeHtml(c.submittedAt)} · Flags: ${c.flaggedCount}</span>
                <div class="toolbar">
                  <button type="button" class="btn btn-secondary btn-sm comm-flag-btn" data-id="${escapeHtml(c.id)}">${icon('flag', 13)} Report Inaccurate Listing</button>
                  ${canVerify && !c.verified ? `<button type="button" class="btn btn-accent btn-sm comm-verify-btn" data-id="${escapeHtml(c.id)}">Verify</button>` : ''}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
        <form id="comm-report-form" class="toolbar">
          <div class="flex-1">
            <label for="comm-report-input" class="sr-only">Add community observation</label>
            <input id="comm-report-input" class="input" type="text" required maxlength="120" placeholder="Add sanitized road or supply observation..." />
          </div>
          <button type="submit" class="btn btn-secondary btn-sm">Submit Report</button>
        </form>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Preparedness Checklist</h3>
          <span class="badge badge-palm">${checkedCount} / ${state.checklist.length} Ready</span>
        </div>
        <div class="stack-sm">
          ${state.checklist.map((item) => `
            <label class="row-check">
              <input type="checkbox" class="prep-item-chk" data-id="${escapeHtml(item.id)}" ${item.checked ? 'checked' : ''} />
              <span>${escapeHtml(state.lang === 'ta' && CHECKLIST_TA[item.id] ? CHECKLIST_TA[item.id] : item.label)}</span>
            </label>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Firestore Security Rules (<code>firestore.rules</code>)</h3>
            <p class="card-subtitle">Role-based access control and zero-negative-stock invariants.</p>
          </div>
          <div class="toolbar">
            <button id="rules-copy-btn" type="button" class="btn btn-secondary btn-sm">${icon('copy', 14)} Copy</button>
            <button id="rules-dl-btn" type="button" class="btn btn-primary btn-sm">${icon('download', 14)} Download</button>
          </div>
        </div>
        <pre class="code-preview">${escapeHtml(FIRESTORE_RULES_PREVIEW)}</pre>
      </div>
    </div>
  `;
}
