// ============================================================
// Guard de rutas por rol y permisos por usuario
// ============================================================
import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import { usePermisosModuloStore } from "@/store/permisosModuloStore";
import type { Rol } from "@/types";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { LogOut } from "lucide-react";

interface Props {
  rolesPermitidos: Rol[];
}

export function RutaProtegida({ rolesPermitidos }: Props) {
  const { usuario, cargando } = useAuthStore();
  const location = useLocation();
  const { overrides, cargarUsuariosFirebase, usuariosFirebase } = usePermisosModuloStore();

  useEffect(() => {
    if (usuario && usuariosFirebase.length === 0) {
      void cargarUsuariosFirebase();
    }
  }, [usuario, usuariosFirebase.length, cargarUsuariosFirebase]);

  if (cargando) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-slate-500">Cargando…</div>
      </div>
    );
  }

  if (!usuario) {
    return <Navigate to="/login" replace />;
  }

  if (usuario.estatus === "inactivo" || (usuario.estatus as string) === "eliminado") {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
        <div className="max-w-md w-full bg-white p-8 rounded-2xl shadow-sm border border-slate-200 text-center">
          <h1 className="text-2xl font-bold text-red-600">Cuenta inactiva</h1>
          <p className="mt-2 text-slate-600 mb-6">
            Contacta al administrador para reactivar tu cuenta.
          </p>
          <button
            onClick={() => signOut(auth)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-800 text-white text-sm font-semibold rounded-lg hover:bg-slate-900 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  if (!rolesPermitidos.includes(usuario.rol)) {
    return <Navigate to="/sin-permiso" replace />;
  }

  const overridesUsuario = overrides[usuario.uid] || {};
  const rutaActual = location.pathname;
  const permisoBloqueado = Object.entries(overridesUsuario).some(
    ([claveModulo, nivel]) => nivel === "none" && claveModulo.startsWith(`${rutaActual}::`)
  );

  if (permisoBloqueado) {
    return <Navigate to="/sin-permiso" replace />;
  }

  return <Outlet />;
}