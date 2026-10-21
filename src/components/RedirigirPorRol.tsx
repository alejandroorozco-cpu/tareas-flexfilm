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
  
  // Redirección para roles específicos
  if (usuario.rol === "operador") return <Navigate to="/operador" replace />;
  if (usuario.rol === "comprador") return <Navigate to="/supervisor/compras" replace />;
  
  // AQUÍ ESTÁ EL CAMBIO: Auditores y Auditados van directo a su módulo
  if (usuario.rol === "auditor" || usuario.rol === "auditado") {
    return <Navigate to="/supervisor/auditoria" replace />;
  }

  // Admins y Supervisores van al Dashboard principal
  return <Navigate to="/supervisor" replace />;
}