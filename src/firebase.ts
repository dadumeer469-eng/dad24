import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, setPersistence, browserLocalPersistence } from "firebase/auth";
import {
  initializeFirestore,
  getFirestore,
  setLogLevel,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getAnalytics, isSupported } from "firebase/analytics";
import appletConfig from "../firebase-applet-config.json";

// Silence verbose Firebase network warnings in restricted environments
setLogLevel("error");

// Safe loading of config using Vite environment variables or local applet fallback
const firebaseConfig = {
  apiKey: (import.meta as any).env.VITE_FIREBASE_API_KEY || appletConfig.apiKey,
  authDomain: (import.meta as any).env.VITE_FIREBASE_AUTH_DOMAIN || appletConfig.authDomain,
  projectId: (import.meta as any).env.VITE_FIREBASE_PROJECT_ID || appletConfig.projectId,
  storageBucket: (import.meta as any).env.VITE_FIREBASE_STORAGE_BUCKET || appletConfig.storageBucket,
  messagingSenderId: (import.meta as any).env.VITE_FIREBASE_MESSAGING_SENDER_ID || appletConfig.messagingSenderId,
  appId: (import.meta as any).env.VITE_FIREBASE_APP_ID || appletConfig.appId,
  measurementId: (import.meta as any).env.VITE_FIREBASE_MEASUREMENT_ID || (appletConfig as any).measurementId,
};

// Initialize Firebase App
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Initialize Analytics safely (only if supported and measurementId is present)
let analytics: any = null;
if (firebaseConfig.measurementId && typeof window !== "undefined") {
  isSupported().then((supported) => {
    if (supported) {
      try {
        analytics = getAnalytics(app);
      } catch (e) {
        console.warn("Analytics initialization skipped:", e);
      }
    }
  }).catch(() => {
    // Ignore analytics check failures in restricted iframe/sandbox environments
  });
}

// Persistent IndexedDB multi-tab local cache cuts repeat Firestore reads dramatically
// while keeping auto-detect long-polling for restricted networks.
const databaseId = (import.meta as any).env.VITE_FIREBASE_DATABASE_ID || appletConfig.firestoreDatabaseId;
let dbInstance;
try {
  const settings = {
    experimentalAutoDetectLongPolling: true,
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  };
  dbInstance = databaseId
    ? initializeFirestore(app, settings, databaseId)
    : initializeFirestore(app, settings);
} catch {
  // Already initialized (e.g. hot reload) — reuse existing Firestore instance
  dbInstance = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
}
const db = dbInstance;

// Initialize Auth with local persistence (gracefully ignores restricted WebView storage errors)
const auth = getAuth(app);
if (typeof window !== "undefined") {
  setPersistence(auth, browserLocalPersistence).catch(() => {
    // Fallback to default in-memory/session persistence if storage is restricted
  });
}
const storage = getStorage(app);

// Graceful FireStore Error Mapper for diagnostics
export function handleFirestoreError(err: any): string {
  const isQuota = err?.code === "resource-exhausted" || err?.message?.includes("Quota");
  if (isQuota) {
    console.warn(
      "Firebase Quota Notice: Free daily read units reached for project gen-lang-client-0422088194.\n" +
      "Database URL: https://console.firebase.google.com/project/gen-lang-client-0422088194/firestore/databases/ai-studio-1ab132d4-43e2-4cce-bcc4-70c5fbc725d3/data?openUpgradeDialog=true"
    );
    return "Dadu's daily Firebase limits reached! Everything will continue to run beautifully offline.";
  }
  console.error("Firestore operation failure:", err);
  if (err?.code === "permission-denied") {
    return "Database permission denied. (Database ke rules lagane/auth permissions check karein).";
  }
  return err?.message || "Something went wrong in real-time communication. Please reload.";
}

// Recursively remove undefined fields to avoid Firestore "Unsupported field value: undefined" validation errors
export function cleanObject<T = any>(obj: any): T {
  if (obj === null || obj === undefined) return obj;
  if (obj instanceof Date) return obj as any;
  if (Array.isArray(obj)) {
    return obj.map(v => cleanObject(v)) as any;
  }
  if (typeof obj === 'object') {
    const proto = Object.getPrototypeOf(obj);
    if (proto !== null && proto !== Object.prototype) {
      return obj;
    }
    const cleaned: any = {};
    for (const key of Object.keys(obj)) {
      const val = obj[key];
      if (val !== undefined) {
        cleaned[key] = cleanObject(val);
      }
    }
    return cleaned;
  }
  return obj;
}

export { app, db, auth, storage, analytics, firebaseConfig, databaseId };
