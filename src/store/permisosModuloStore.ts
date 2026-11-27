import { create } from "zustand";
import { collection, doc, getDocs, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Usuario } from "@/types";
import type { NivelPermiso, OverridesPorUsuario } from "@/config/modulos";

export interface UsuarioPermisoItem {
  uid: string;
  nombre: string;
  email: string;
  rol: string;
  departamento?: string;
  estatus?: string;
}

const STORAGE_KEY = "flexfilm_permisos_modulos_v1";

function cargarOverridesLocal(): OverridesPorUsuario {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function persistirOverridesLocal(data: OverridesPorUsuario): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignorar si localStorage no está disponible
  }
}

interface PermisosModuloState {
  usuariosFirebase: UsuarioPermisoItem[];
  cargandoUsuarios: boolean;
  overrides: OverridesPorUsuario;
  cargarUsuariosFirebase: () => Promise<void>;
  setPermisoUsuarioModulo: (
    uid: string,
    moduloKey: string,
    nivel: NivelPermiso | null,
    guardarEnFirestore?: boolean
  ) => Promise<void>;
  limpiarOverridesUsuario: (uid: string) => void;
}

export const usePermisosModuloStore = create<PermisosModuloState>((set, get) => ({
  usuariosFirebase: [],
  cargandoUsuarios: false,
  overrides: cargarOverridesLocal(),

  cargarUsuariosFirebase: async () => {
    set({ cargandoUsuarios: true });
    try {
      const snap = await getDocs(collection(db, "users"));
      const lista: UsuarioPermisoItem[] = snap.docs.map((d) => {
        const data = d.data() as Usuario;
        return {
          uid: data.uid || d.id,
          nombre: data.nombre || data.email || d.id,
          email: data.email || "",
          rol: (data.rol || "").toString(),
          departamento: data.departamento,
          estatus: data.estatus,
        };
      });
      set({ usuariosFirebase: lista, cargandoUsuarios: false });
    } catch {
      set({ cargandoUsuarios: false });
    }
  },

  setPermisoUsuarioModulo: async (
    uid: string,
    moduloKey: string,
    nivel: NivelPermiso | null,
    guardarEnFirestore = false
  ) => {
    const actual = { ...get().overrides };
    const delUsuario = { ...(actual[uid] || {}) };

    if (nivel === null) {
      delete delUsuario[moduloKey];
    } else {
      delUsuario[moduloKey] = nivel;
    }

    if (Object.keys(delUsuario).length === 0) {
      delete actual[uid];
    } else {
      actual[uid] = delUsuario;
    }

    persistirOverridesLocal(actual);
    set({ overrides: actual });

    if (guardarEnFirestore) {
      await updateDoc(doc(db, "users", uid), {
        permisosModulos: delUsuario,
      });
    }
  },

  limpiarOverridesUsuario: (uid: string) => {
    const actual = { ...get().overrides };
    delete actual[uid];
    persistirOverridesLocal(actual);
    set({ overrides: actual });
  },
}));