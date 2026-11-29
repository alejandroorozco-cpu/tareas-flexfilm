import { Menu, Search, Bell, LogOut, ChevronDown, Sun, Moon } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";
import { logout } from "@/features/auth/authService";
import { ChipComidaGlobal } from "@/features/comida/ChipComidaGlobal";

interface Props {
  onAbrirSidebar: () => void;
}

export function Header({ onAbrirSidebar }: Props) {
  const { usuario } = useAuthStore();
  const navigate = useNavigate();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();

  const esOscuro = resolvedTheme === "dark";

  async function handleLogout() {
    await logout();
    toast.success("Sesion cerrada");
    navigate("/login", { replace: true });
  }

  const iniciales = (usuario?.nombre || "?")
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30 flex items-center px-4 sm:px-6 gap-3 transition-colors duration-200">
      <button
        type="button"
        onClick={onAbrirSidebar}
        className="lg:hidden p-2 -ml-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
      >
        <Menu className="w-5 h-5" />
      </button>

      <div className="flex-1 max-w-md hidden sm:block">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar tarea, incidencia..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand/40 focus:bg-white dark:focus:bg-slate-800 transition-colors"
          />
        </div>
      </div>

      <div className="flex-1 sm:hidden" />

      <ChipComidaGlobal />

      <button
        type="button"
        onClick={() => setTheme(esOscuro ? "light" : "dark")}
        aria-label={esOscuro ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
        title={esOscuro ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
        className="relative p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
      >
        {esOscuro ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
      </button>

      <button
        type="button"
        className="relative p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
      >
        <Bell className="w-5 h-5" />
      </button>

      <div className="relative">
        <button
          type="button"
          onClick={() => setMenuAbierto(!menuAbierto)}
          className="flex items-center gap-2 pl-2 pr-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
        >
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden"
            style={{
              backgroundColor: usuario?.colorTarjeta || "#2563eb",
              color: "#fff",
            }}
          >
            {iniciales}
          </div>
          <div className="hidden sm:block text-left">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight">
              {usuario?.nombre}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wide leading-tight">
              {usuario?.rol}
            </div>
          </div>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
        </button>

        {menuAbierto && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setMenuAbierto(false)}
            />
            <div className="absolute right-0 top-full mt-1 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1 z-50 animate-fade-in">
              <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {usuario?.nombre}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{usuario?.email}</div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-left transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Cerrar sesion
              </button>
            </div>
          </>
        )}
      </div>
    </header>
  );
}