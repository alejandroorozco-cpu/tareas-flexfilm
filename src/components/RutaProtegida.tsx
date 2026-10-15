// ============================================================
// Guard de rutas por rol
// ============================================================
import { Navigate, Outlet } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import type { Rol } from "@/types";

interface Props {
  rolesPermitidos: Rol[];
}

export function RutaProtegida({ rolesPermitidos }: Props) {
  const { usuario, cargando } = useAuthStore();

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

  if (usuario.estatus === "inactivo") {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-bold text-red-600">Cuenta inactiva</h1>
          <p className="mt-2 text-slate-600">
            Contacta al administrador para reactivar tu cuenta.
          </p>
        </div>
      </div>
    );
  }

  if (!rolesPermitidos.includes(usuario.rol)) {
    return <Navigate to="/sin-permiso" replace />;
  }

  return <Outlet />;
}
