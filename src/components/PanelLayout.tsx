import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { useAuthStore } from "@/store/authStore";
import { ModoComidaProvider } from "@/features/comida/ModoComidaProvider";
import { useSincronizarHora } from "@/hooks/useSincronizarHora";

export function PanelLayout() {
  const { usuario } = useAuthStore();
  const [sidebarAbierto, setSidebarAbierto] = useState(false);

  useSincronizarHora();

  if (!usuario) return null;

  return (
    <ModoComidaProvider>
      <div className="min-h-screen bg-slate-50 flex">
        <Sidebar
          rol={usuario.rol}
          abierto={sidebarAbierto}
          onCerrar={() => setSidebarAbierto(false)}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          <Header onAbrirSidebar={() => setSidebarAbierto(true)} />
          <main className="flex-1">
            <Outlet />
          </main>
        </div>
      </div>
    </ModoComidaProvider>
  );
}
