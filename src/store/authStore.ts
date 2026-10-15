// ============================================================
// Store global de autenticación (Zustand)
// ============================================================
import { create } from "zustand";
import type { Usuario } from "@/types";

interface AuthState {
  usuario: Usuario | null;
  cargando: boolean;
  setUsuario: (u: Usuario | null) => void;
  setCargando: (v: boolean) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  usuario: null,
  cargando: true,
  setUsuario: (u) => set({ usuario: u }),
  setCargando: (v) => set({ cargando: v }),
  logout: () => set({ usuario: null, cargando: false }),
}));
