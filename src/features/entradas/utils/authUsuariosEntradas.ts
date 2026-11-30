import type { Usuario } from "@/types";
import { useAuthStore } from "@/store/authStore";

function limpiarNombre(raw?: string | null): string {
  if (!raw) return "";
  return raw.toString().trim().toUpperCase();
}

function extraerNombreDeUsuario(u?: Usuario | null): string {
  if (!u) return "";
  if (u.nombre && u.nombre.trim()) {
    return limpiarNombre(u.nombre);
  }
  if (u.email) {
    return limpiarNombre(u.email.split("@")[0].replace(/[._-]+/g, " "));
  }
  return "";
}

export function resolverNombreUsuarioFirebase(): string {
  return extraerNombreDeUsuario(useAuthStore.getState().usuario);
}

export function suscribirUsuarioFirebase(cb: (nombre: string) => void): () => void {
  const inicial = resolverNombreUsuarioFirebase();
  if (inicial) cb(inicial);

  const unsubStore = useAuthStore.subscribe((state) => {
    const n = extraerNombreDeUsuario(state.usuario);
    if (n) cb(n);
  });

  return () => {
    unsubStore();
  };
}