import { ControlStock } from "./components/ControlStock";
import { MotorStock } from "./components/MotorStock";
import { useAuthStore } from "@/store/authStore";

export function PaginaStock() {
  const { usuario } = useAuthStore();
  // @ts-ignore
  const userRole = (usuario as any)?.rol || "usuario";
  const esAdmin = userRole === "admin" || userRole === "auditor";

  return (
    <div className="min-h-screen bg-slate-100">
      {esAdmin && <MotorStock />}
      <ControlStock />
    </div>
  );
}