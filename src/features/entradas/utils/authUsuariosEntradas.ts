import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../../../lib/firebase";
import { useAuthStore } from "../../../store/authStore";

function limpiarNombre(raw?: string | null): string {
  if (!raw) return "";
  return raw.toString().trim().toUpperCase();
}

export function resolverNombreUsuarioFirebase(): string {
  const storeUser = useAuthStore.getState().usuario as any;
  if (storeUser) {
    const desdeStore =
      storeUser.nombre ||
      storeUser.fullName ||
      storeUser.displayName ||
      storeUser.name ||
      "";
    if (desdeStore && desdeStore.toString().trim()) {
      return limpiarNombre(desdeStore);
    }
    if (storeUser.email) {
      return limpiarNombre(storeUser.email.split("@")[0].replace(/[._-]+/g, " "));
    }
  }

  const fbUser = auth.currentUser;
  if (fbUser) {
    if (fbUser.displayName && fbUser.displayName.trim()) {
      return limpiarNombre(fbUser.displayName);
    }
    if (fbUser.email) {
      return limpiarNombre(fbUser.email.split("@")[0].replace(/[._-]+/g, " "));
    }
  }

  return "";
}

export function suscribirUsuarioFirebase(cb: (nombre: string) => void): () => void {
  const inicial = resolverNombreUsuarioFirebase();
  if (inicial) cb(inicial);

  const unsubStore = useAuthStore.subscribe((state) => {
    const u = state.usuario as any;
    if (!u) return;
    const n =
      u.nombre ||
      u.fullName ||
      u.displayName ||
      u.name ||
      (u.email ? u.email.split("@")[0].replace(/[._-]+/g, " ") : "");
    if (n && n.toString().trim()) {
      cb(limpiarNombre(n));
    }
  });

  const unsubAuth = onAuthStateChanged(auth, (user) => {
    if (!user) return;
    const n =
      user.displayName ||
      (user.email ? user.email.split("@")[0].replace(/[._-]+/g, " ") : "");
    if (n && n.trim()) {
      cb(limpiarNombre(n));
    }
  });

  return () => {
    unsubStore();
    unsubAuth();
  };
}