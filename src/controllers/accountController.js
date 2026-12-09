import { appState, notify, resetDemoState } from '../store/appStore.js';
import { sanitizeText } from '../utils/validation.js';
import { signInFirebaseEmail, signOutFirebase } from '../services/firebaseService.js';
import { executeAllAutomatedTests } from '../utils/testRunner.js';

/**
 * Builds event handlers for Account Login/Session, RBAC Role Switcher, and Test Runner.
 * @param {Function} showToast
 * @param {Function} setTestResults
 * @param {Function} render
 */
export function buildRbacHandlers(showToast, setTestResults, render) {
  return {
    onRoleChange: (role) => {
      appState.role = role;
      appState.placeHazardMode = false;
      showToast(`Prototype role switched to ${role}.`);
      notify();
    },
    onResetDemo: () => {
      resetDemoState();
      showToast('DEMO dataset restored to initial state.', 'success');
      render();
    },
    onFirebaseLogin: async (email, password) => {
      const cleanEmail = sanitizeText(email);
      if (!cleanEmail || !password) {
        showToast('Please enter both email and password.', 'error');
        return;
      }
      const res = await signInFirebaseEmail(appState.firebaseStatus, cleanEmail, password);
      if (!res.ok) {
        showToast(res.reason, 'error');
        return;
      }
      appState.authUser = { uid: res.uid };
      appState.role = res.role;
      showToast(`Signed in via Firebase (${res.role}).`, 'success');
      notify(false);
    },
    onFirebaseLogout: async () => {
      await signOutFirebase(appState.firebaseStatus);
      appState.authUser = null;
      appState.role = 'Public';
      showToast('Signed out.');
      notify(false);
    },
    onRunTests: async () => {
      const results = await executeAllAutomatedTests();
      setTestResults(results);
      const passed = results.filter((t) => t.pass).length;
      showToast(`Automated test suite finished: ${passed}/${results.length} passed.`, passed === results.length ? 'success' : 'error');
      render();
    }
  };
}
