import { Navigate } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";

export function RedirigirPorRol() {
  const { usuario, cargando } = useAuthStore();

  if (cargando) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        Cargando…
      </div>
    );
  }

  if (!usuario) return <Navigate to="/login" replace />;
  if (usuario.rol === "operador") return <Navigate to="/operador" replace />;
  if (usuario.rol === "comprador") return <Navigate to="/supervisor/compras" replace />;
  return <Navigate to="/supervisor" replace />;
}
