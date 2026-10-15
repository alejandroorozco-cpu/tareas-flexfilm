// ============================================================
// Firebase — App principal + App secundaria (para crear usuarios)
// ============================================================
import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getAuth,
  connectAuthEmulator,
  type Auth,
} from "firebase/auth";
import {
  getFirestore,
  enableIndexedDbPersistence,
  connectFirestoreEmulator,
  type Firestore,
} from "firebase/firestore";
import {
  getStorage,
  connectStorageEmulator,
  type FirebaseStorage,
} from "firebase/storage";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// ------------------------------------------------------------
// App principal
// ------------------------------------------------------------
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app);
export const storage: FirebaseStorage = getStorage(app);

// ------------------------------------------------------------
// App secundaria — SOLO para crear usuarios sin cerrar sesión
// del supervisor/admin que está logueado.
// ------------------------------------------------------------
const secondaryApp =
  getApps().find((a) => a.name === "secondary") ??
  initializeApp(firebaseConfig, "secondary");

export const secondaryAuth: Auth = getAuth(secondaryApp);

// ------------------------------------------------------------
// Persistencia offline (Firestore)
// ------------------------------------------------------------
try {
  enableIndexedDbPersistence(db).catch((err) => {
    if (err.code === "failed-precondition") {
      console.warn("Persistencia offline: múltiples pestañas abiertas.");
    } else if (err.code === "unimplemented") {
      console.warn("Persistencia offline: no soportada en este navegador.");
    }
  });
} catch (e) {
  console.warn("Error activando persistencia offline:", e);
}

// ------------------------------------------------------------
// Modo emulador (opcional, comentado por defecto)
// ------------------------------------------------------------
// if (import.meta.env.DEV) {
//   connectAuthEmulator(auth, "http://localhost:9099");
//   connectFirestoreEmulator(db, "localhost", 8080);
//   connectStorageEmulator(storage, "localhost", 9199);
// }

export { app };
