import { ROLES, hasPermission } from '../utils/permissions.js';
import { escapeHtml } from '../utils/validation.js';
import { icon } from '../components/icons.js';

export function renderRbacTestsPage(container, state, testResults, handlers) {
  const permissionRows = [
    ['View Public Dashboard & Relief Centres', 'viewPublicDashboard'],
    ['Submit Relief Request / Community Report', 'submitRequest'],
    ['Report Inaccurate Listing', 'flagListing'],
    ['Run Swarm Orchestration', 'runOrchestration'],
    ['Confirm / Reject Proposed Orders', 'confirmOrder'],
    ['Accept / Decline Assigned Deliveries', 'acceptDeclineOrder'],
    ['Update Delivery Transit / Delivered', 'updateDeliveryTransit'],
    ['Volunteer GPS Opt-In', 'volunteerGpsOptIn'],
    ['Place & Manage Hazard Zones', 'placeHazard'],
    ['Verify & Update Relief Centres', 'manageCentres'],
    ['Manage Supply Listings & Restock', 'manageSupplies'],
    ['Verify Community Reports', 'verifyCommunityReport'],
    ['Manage System Configuration', 'manageSystemConfig']
  ];

  const passedCount = testResults ? testResults.filter((r) => r.pass).length : 0;

  container.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:16px; margin-bottom:16px;">
      <!-- Login / Account Session Card -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${icon('shield', 16)} RLS WORKERS Account &amp; Session Mode</h2>
            <p class="card-subtitle">Works with zero Firebase keys in local DEMO mode, or connect Firebase Auth in <code>.env</code>.</p>
          </div>
          <span class="badge ${state.firebaseStatus.configured ? 'badge-palm' : 'badge-turmeric'}">
            ${escapeHtml(state.firebaseStatus.mode)} SESSION
          </span>
        </div>

        <div class="grid-2">
          <form id="login-auth-form" class="card-sub">
            <strong style="display:block; margin-bottom:8px;">Firebase Sign-In (Optional)</strong>
            <div class="form-row">
              <label for="login-email">Email</label>
              <input id="login-email" class="input" type="email" autocomplete="username" placeholder="operator@rls-workers.example" ${state.firebaseStatus.configured ? 'required' : 'disabled'} />
            </div>
            <div class="form-row">
              <label for="login-password">Password</label>
              <input id="login-password" class="input" type="password" autocomplete="current-password" placeholder="••••••••" ${state.firebaseStatus.configured ? 'required' : 'disabled'} />
            </div>
            <div class="toolbar">
              <button type="submit" class="btn btn-primary btn-sm" ${state.firebaseStatus.configured ? '' : 'disabled'}>Sign In with Firebase</button>
              ${state.authUser ? `<button id="logout-btn" type="button" class="btn btn-secondary btn-sm">Sign Out</button>` : ''}
            </div>
          </form>

          <div class="card-sub">
            <strong style="display:block; margin-bottom:6px;">Active Prototype Role Switcher</strong>
            <p class="card-subtitle" style="margin-bottom:10px;">
              Use the buttons below in DEMO mode to verify how RLS WORKERS restricts actions per role. Real enforcement runs server-side in <code>firestore.rules</code>.
            </p>
            <div class="pill-group" role="group" aria-label="Role switcher" style="margin-bottom:10px;">
              ${ROLES.map((r) => `
                <button type="button" class="pill-btn rbac-role-btn ${state.role === r ? 'active' : ''}" data-role="${r}">${r}</button>
              `).join('')}
            </div>
            <div class="toolbar">
              <button id="rbac-reset-demo-btn" type="button" class="btn btn-secondary btn-sm">Reset DEMO Data</button>
            </div>
          </div>
        </div>
      </div>

      <!-- RBAC Permissions Matrix -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Role-Based Access Control Matrix</h3>
            <p class="card-subtitle">Active Role: <strong>${escapeHtml(state.role)}</strong></p>
          </div>
          <span class="badge badge-river">5 Roles</span>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Action / Capability</th>
                ${ROLES.map((r) => `<th>${r}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${permissionRows.map(([label, permKey]) => `
                <tr>
                  <td><strong>${escapeHtml(label)}</strong></td>
                  ${ROLES.map((r) => `<td>${hasPermission(r, permKey) ? icon('check', 15) : '—'}</td>`).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Automated Test Runner -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Automated In-Browser Verification</h3>
            <p class="card-subtitle">Executes live assertions against ES modules (<code>distance</code>, <code>inventory</code>, <code>agents</code>, <code>orders</code>, <code>permissions</code>).</p>
          </div>
          <button id="rbac-run-tests-btn" type="button" class="btn btn-primary">${icon('play', 15)} Run All Tests</button>
        </div>

        <div class="${testResults ? (passedCount === testResults.length ? 'notice-box' : 'warn-box') : 'notice-box'}" style="margin-bottom:12px;">
          ${testResults
            ? `Test Summary: ${passedCount} / ${testResults.length} passed (${passedCount === testResults.length ? 'ALL PASS' : 'CHECK FAILURES'}).`
            : 'Click "Run All Tests" to execute automated verification.'}
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Test Name</th>
                <th>Status</th>
                <th>Expected</th>
                <th>Actual</th>
              </tr>
            </thead>
            <tbody>
              ${testResults ? testResults.map((t) => `
                <tr>
                  <td><strong>${escapeHtml(t.name)}</strong></td>
                  <td><span class="${t.pass ? 'test-pass' : 'test-fail'}">${t.pass ? 'PASS' : 'FAIL'}</span></td>
                  <td>${escapeHtml(t.expected)}</td>
                  <td>${escapeHtml(t.actual)}</td>
                </tr>
              `).join('') : '<tr><td colspan="4" class="card-subtitle">No tests run yet in this session.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('.rbac-role-btn').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onRoleChange(btn.dataset.role));
  });
  container.querySelector('#rbac-run-tests-btn').addEventListener('click', handlers.onRunTests);
  container.querySelector('#rbac-reset-demo-btn').addEventListener('click', handlers.onResetDemo);
  container.querySelector('#login-auth-form').addEventListener('submit', (e) => {
    e.preventDefault();
    handlers.onFirebaseLogin(
      container.querySelector('#login-email').value,
      container.querySelector('#login-password').value
    );
  });
  const logoutBtn = container.querySelector('#logout-btn');
  if (logoutBtn) logoutBtn.addEventListener('click', handlers.onFirebaseLogout);
}
