/**
 * Optional Firebase Authentication & Cloud Firestore connector for RLS WORKERS.
 * Automatically falls back to zero-config DEMO mode with localStorage persistence
 * when Firebase environment credentials are absent.
 */
const STORAGE_KEY = 'rls_workers_demo_v1';

export function getFirebaseEnvConfig() {
  const env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : {};
  const cfg = {
    apiKey: env.VITE_FIREBASE_API_KEY || '',
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: env.VITE_FIREBASE_APP_ID || ''
  };
  const configured = Boolean(cfg.apiKey && cfg.projectId && cfg.appId);
  return { configured, cfg };
}

export async function initFirebaseOptional() {
  const { configured, cfg } = getFirebaseEnvConfig();
  if (!configured) {
    return {
      mode: 'DEMO',
      configured: false,
      message: 'Firebase credentials not configured; running cleanly in local DEMO mode.'
    };
  }
  try {
    const appMod = await import('firebase/app');
    const authMod = await import('firebase/auth');
    const fsMod = await import('firebase/firestore');
    const app = appMod.initializeApp(cfg);
    return {
      mode: 'FIREBASE',
      configured: true,
      app,
      auth: authMod.getAuth(app),
      db: fsMod.getFirestore(app),
      authMod,
      fsMod,
      message: `Connected to Firebase project ${cfg.projectId}.`
    };
  } catch (err) {
    return {
      mode: 'DEMO',
      configured: false,
      message: `Firebase unavailable (${err.message}); operating in DEMO mode.`
    };
  }
}

export async function signInFirebaseEmail(firebaseStatus, email, password) {
  if (!firebaseStatus?.configured || !firebaseStatus.auth || !firebaseStatus.authMod) {
    return { ok: false, reason: 'Firebase Auth is not configured; using DEMO role session.' };
  }
  try {
    const cred = await firebaseStatus.authMod.signInWithEmailAndPassword(
      firebaseStatus.auth,
      email,
      password
    );
    const tokenRes = await cred.user.getIdTokenResult();
    const role = tokenRes?.claims?.role || 'Public';
    return { ok: true, uid: cred.user.uid, role };
  } catch (err) {
    return { ok: false, reason: err.message };
  }
}

export async function signOutFirebase(firebaseStatus) {
  if (!firebaseStatus?.configured || !firebaseStatus.auth || !firebaseStatus.authMod) {
    return { ok: true };
  }
  await firebaseStatus.authMod.signOut(firebaseStatus.auth);
  return { ok: true };
}

/**
 * Persists a single document to Cloud Firestore when Firebase is configured;
 * otherwise returns clean DEMO status.
 */
export async function syncDocToFirestoreOptional(firebaseStatus, collectionName, docId, data) {
  if (!firebaseStatus?.configured || !firebaseStatus.db || !firebaseStatus.fsMod) {
    return { ok: true, persisted: 'DEMO' };
  }
  try {
    const { doc, setDoc } = firebaseStatus.fsMod;
    await setDoc(doc(firebaseStatus.db, collectionName, docId), data, { merge: true });
    return { ok: true, persisted: 'FIREBASE' };
  } catch (err) {
    return { ok: false, reason: err.message };
  }
}

/**
 * Subscribes to live Firestore collections when Firebase is configured.
 * Returns an unsubscribe cleanup function.
 */
export function subscribeFirestoreCollections(firebaseStatus, collectionNames, onUpdate) {
  if (!firebaseStatus?.configured || !firebaseStatus.db || !firebaseStatus.fsMod) {
    return () => {};
  }
  const { collection, onSnapshot } = firebaseStatus.fsMod;
  const unsubs = collectionNames.map((name) =>
    onSnapshot(collection(firebaseStatus.db, name), (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (items.length) onUpdate(name, items);
    })
  );
  return () => unsubs.forEach((u) => u());
}

export const saveHazardToFirestoreOptional = (firebaseStatus, hazard) =>
  syncDocToFirestoreOptional(firebaseStatus, 'hazards', hazard.id, hazard);

export function saveDemoSnapshot(snapshot) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    return true;
  } catch {
    return false;
  }
}

export function loadDemoSnapshot() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearDemoSnapshot() {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
