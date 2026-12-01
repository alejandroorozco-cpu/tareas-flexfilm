import { NavLink } from "react-router-dom";
import {
  CalendarDays,
  LayoutDashboard,
  ClipboardList,
  History,
  AlertTriangle,
  Users,
  Settings,
  Package,
  PackageSearch,
  ShoppingCart,
  Calendar,
  FileText,
  Scale,
  ShoppingBag,
  ClipboardCheck,
  Boxes as IconoStock,
  Clock as IconoGin,
  FileSignature as IconoResp,
  Shirt as IconoUnif,
  ArrowLeftRight as IconoTurno,
  Trash2,
  Box as IconoEmpaque,
  ClipboardCheck as IconoVales,
  FileSpreadsheet as IconoBitacora,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldAlert,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useAuthStore } from "@/store/authStore";
import { usePermisosModuloStore } from "@/store/permisosModuloStore";
import { cn } from "@/lib/utils";
import { MenuPermisosModulo } from "@/components/MenuPermisosModulo";
import type { Rol } from "@/types";

const CLAVE_COLAPSADO = "tareas-sidebar-colapsado";

interface Props {
  rol: Rol;
  abierto: boolean;
  onCerrar: () => void;
  colapsado?: boolean;
  onToggleColapsado?: () => void;
}

type SidebarSection = { section: string };
type SidebarItem = { to: string; label: string; icon: any };
type SidebarEntry = SidebarSection | SidebarItem;

const itemsPorRol: Record<Rol, SidebarEntry[]> = {
  admin: [
    { section: 'PRINCIPAL' },
    { to: "/supervisor", label: "Dashboard", icon: LayoutDashboard },
    { section: 'ENTRADAS' },
    { to: "/supervisor/entradas", label: "Registro de Entradas", icon: Package },
    { to: "/supervisor/entrada-proveedores", label: "Entrada Proveedores (FO-005)", icon: FileText },
    { to: "/supervisor/consulta", label: "Consultar Historial", icon: History },
    { section: 'INVENTARIO' },
    { to: "/supervisor/stock", label: "Control de Stock", icon: IconoStock },
    { to: "/supervisor/empaque", label: "Material de Empaque", icon: IconoEmpaque },
    { to: "/supervisor/vales-manuales", label: "Vales Manuales", icon: IconoVales },
    { to: "/supervisor/bitacora-vales", label: "Bitácora Vales", icon: IconoBitacora },
    { section: 'GESTIÓN' },
    { to: "/supervisor/gin", label: "Pendientes GIN", icon: IconoGin },
    { section: 'GESTIÓN' },
    { to: "/supervisor/responsiva", label: "Carta Responsiva", icon: IconoResp },
    { to: "/supervisor/uniformes", label: "Entrega de Uniformes", icon: IconoUnif },
    { to: "/supervisor/turno", label: "Cambio de Turno", icon: IconoTurno },
    { to: "/supervisor/turno-alertas", label: "Alertas de Turno", icon: ShieldAlert },
    { section: 'MÓDULOS' },
    { to: "/supervisor/resumen", label: "Resumen", icon: Calendar },
    { to: "/supervisor/tareas", label: "Tareas", icon: ClipboardList },
    { to: "/supervisor/historial", label: "Historial", icon: History },
    { to: "/supervisor/incidencias", label: "Incidencias", icon: AlertTriangle },
    { to: "/supervisor/inventario", label: "Inventarios", icon: Package },
    { to: "/supervisor/inventario-global", label: "Inventario general", icon: PackageSearch },
    { to: "/supervisor/pedidos", label: "Pedidos", icon: ShoppingCart },
    { to: "/supervisor/compras", label: "Compras", icon: ShoppingBag },
    { to: "/supervisor/scrap", label: "Scrap", icon: Trash2 },
    { to: "/supervisor/rol-turnos", label: "Rol de Turnos", icon: CalendarDays },
    { to: "/supervisor/auditoria", label: "Auditoría", icon: ClipboardCheck },
    { to: "/supervisor/vacaciones", label: "Vacaciones", icon: CalendarDays },
    { to: "/supervisor/tiempo-extra", label: "Tiempo Extra", icon: FileText },
    { to: "/supervisor/equipos", label: "Equipos", icon: Scale },
    { to: "/supervisor/usuarios", label: "Usuarios", icon: Users },
  ],
  supervisor: [
    { section: 'PRINCIPAL' },
    { to: "/supervisor", label: "Dashboard", icon: LayoutDashboard },
    { section: 'ENTRADAS' },
    { to: "/supervisor/entradas", label: "Registro de Entradas", icon: Package },
    { to: "/supervisor/entrada-proveedores", label: "Entrada Proveedores (FO-005)", icon: FileText },
    { to: "/supervisor/consulta", label: "Consultar Historial", icon: History },
    { section: 'INVENTARIO' },
    { to: "/supervisor/stock", label: "Control de Stock", icon: IconoStock },
    { to: "/supervisor/empaque", label: "Material de Empaque", icon: IconoEmpaque },
    { to: "/supervisor/vales-manuales", label: "Vales Manuales", icon: IconoVales },
    { to: "/supervisor/bitacora-vales", label: "Bitácora Vales", icon: IconoBitacora },
    { section: 'GESTIÓN' },
    { to: "/supervisor/gin", label: "Pendientes GIN", icon: IconoGin },
    { section: 'GESTIÓN' },
    { to: "/supervisor/responsiva", label: "Carta Responsiva", icon: IconoResp },
    { to: "/supervisor/uniformes", label: "Entrega de Uniformes", icon: IconoUnif },
    { to: "/supervisor/turno", label: "Cambio de Turno", icon: IconoTurno },
    { to: "/supervisor/turno-alertas", label: "Alertas de Turno", icon: ShieldAlert },
    { section: 'MÓDULOS' },
    { to: "/supervisor/resumen", label: "Resumen", icon: Calendar },
    { to: "/supervisor/tareas", label: "Tareas", icon: ClipboardList },
    { to: "/supervisor/historial", label: "Historial", icon: History },
    { to: "/supervisor/incidencias", label: "Incidencias", icon: AlertTriangle },
    { to: "/supervisor/inventario", label: "Inventarios", icon: Package },
    { to: "/supervisor/inventario-global", label: "Inventario general", icon: PackageSearch },
    { to: "/supervisor/pedidos", label: "Pedidos", icon: ShoppingCart },
    { to: "/supervisor/compras", label: "Compras", icon: ShoppingBag },
    { to: "/supervisor/scrap", label: "Scrap", icon: Trash2 },
    { to: "/supervisor/rol-turnos", label: "Rol de Turnos", icon: CalendarDays },
    { to: "/supervisor/auditoria", label: "Mis No Conformidades", icon: ClipboardCheck },
    { to: "/supervisor/vacaciones", label: "Vacaciones", icon: CalendarDays },
    { to: "/supervisor/tiempo-extra", label: "Tiempo Extra", icon: FileText },
    { to: "/supervisor/equipos", label: "Equipos", icon: Scale },
  ],
  operador: [
    { section: 'PRINCIPAL' },
    { to: "/operador", label: "Dashboard", icon: LayoutDashboard },
    { section: 'MÓDULOS' },
    { to: "/operador/inventario", label: "Mi inventario", icon: Package },
    { to: "/supervisor/entrada-proveedores", label: "Entrada Proveedores (FO-005)", icon: FileText },
    { to: "/operador/pedidos", label: "Pedidos", icon: ShoppingCart },
    { to: "/operador/tiempo-extra", label: "Tiempo Extra", icon: FileText },
    { to: "/operador/auditoria", label: "Mis No Conformidades", icon: ClipboardCheck },
    { to: "/operador/vales-manuales", label: "Vales Manuales", icon: IconoVales },
    { to: "/operador/bitacora-vales", label: "Bitácora Vales", icon: IconoBitacora },
    { to: "/operador/equipos", label: "Equipos", icon: Scale },
    { to: "/operador/historial", label: "Historial", icon: History },
    { to: "/operador/incidencias", label: "Incidencias", icon: AlertTriangle },
    { to: "/supervisor/vacaciones", label: "Vacaciones", icon: CalendarDays },
  ],
  comprador: [
    { section: 'PRINCIPAL' },
    { to: "/supervisor", label: "Dashboard", icon: LayoutDashboard },
    { section: 'GESTIÓN' },
    { to: "/supervisor/gin", label: "Pendientes GIN", icon: IconoGin },
    { section: 'MÓDULOS' },
    { to: "/supervisor/compras", label: "Compras", icon: ShoppingBag },
    { to: "/supervisor/scrap", label: "Scrap", icon: Trash2 },
    { to: "/supervisor/rol-turnos", label: "Rol de Turnos", icon: CalendarDays },
    { to: "/supervisor/auditoria", label: "Mis No Conformidades", icon: ClipboardCheck },
    { to: "/supervisor/vacaciones", label: "Vacaciones", icon: CalendarDays },
  ],
  auditado: [
    { section: 'PRINCIPAL' },
    { to: "/supervisor/auditoria", label: "Mis No Conformidades", icon: ClipboardCheck },
    { to: "/supervisor/vacaciones", label: "Vacaciones", icon: CalendarDays },
  ],
  auditor: [
    { section: 'PRINCIPAL' },
    { to: "/supervisor/auditoria", label: "Auditoría", icon: ClipboardCheck },
    { to: "/supervisor/usuarios", label: "Usuarios", icon: Users },
    { to: "/supervisor/vacaciones", label: "Vacaciones", icon: CalendarDays },
  ],
};

const getClaseNavLink = (esColapsado: boolean) => ({ isActive }: { isActive: boolean }) =>
  cn(
    "group relative flex items-center rounded-xl text-sm font-medium overflow-hidden",
    esColapsado ? "lg:justify-center lg:px-0 px-3" : "gap-3 px-3",
    "py-2.5 transition-[color,background,box-shadow,transform] duration-200 ease-smooth active:scale-[0.985]",
    "before:content-[''] before:absolute before:left-0 before:top-[20%] before:bottom-[20%] before:w-[3px] before:rounded-full",
    "before:bg-sky-400 before:shadow-[0_0_10px_#38bdf8,0_0_18px_rgba(37,99,235,0.85)]",
    "before:transition-[opacity,transform] before:duration-200 before:ease-smooth",
    isActive
      ? "text-white bg-gradient-to-r from-blue-600/30 via-blue-500/12 to-transparent border border-sky-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_4px_16px_-4px_rgba(37,99,235,0.45)] before:opacity-100 before:scale-y-100"
      : "text-slate-400 border border-transparent hover:text-white hover:bg-gradient-to-r hover:from-blue-600/20 hover:via-blue-500/5 hover:to-transparent before:opacity-0 before:scale-y-50 hover:before:opacity-90 hover:before:scale-y-100"
  );

export function Sidebar({ rol, abierto, onCerrar, colapsado, onToggleColapsado }: Props) {
  const rolNormalizado = (rol || "").toString().toLowerCase() as Rol;
  const items = itemsPorRol[rolNormalizado] || [];

  const puedeConfig = rolNormalizado === "admin";
  const [colapsadoLocal, setColapsadoLocal] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CLAVE_COLAPSADO) === "1";
    } catch {
      return false;
    }
  });

  const estaColapsado = colapsado ?? colapsadoLocal;

  useEffect(() => {
    try {
      localStorage.setItem(CLAVE_COLAPSADO, estaColapsado ? "1" : "0");
    } catch {
      // Ignorar errores de almacenamiento en modo privado
    }
  }, [estaColapsado]);

  const manejarToggleColapso = () => {
    if (onToggleColapsado) {
      onToggleColapsado();
    } else {
      setColapsadoLocal((prev) => !prev);
    }
  };

  const [menuModulo, setMenuModulo] = useState<{ abierto: boolean; x: number; y: number; key: string; label: string }>({ abierto: false, x: 0, y: 0, key: "", label: "" });
  const usuarioActivo = useAuthStore((state) => state.usuario);
  const { overrides, usuariosFirebase, cargarUsuariosFirebase } = usePermisosModuloStore();

  useEffect(() => {
    if (usuarioActivo && usuariosFirebase.length === 0) {
      void cargarUsuariosFirebase();
    }
  }, [usuarioActivo, usuariosFirebase.length, cargarUsuariosFirebase]);

  const overridesUsuario = usuarioActivo ? (overrides[usuarioActivo.uid] || {}) : {};
  const estaBloqueadoPorUsuario = (to: string, label: string) => {
    if (!usuarioActivo) return false;
    if (overridesUsuario[`${to}::${label}`] === "none") return true;
    return Object.entries(overridesUsuario).some(
      ([clave, nivel]) => nivel === "none" && clave.startsWith(`${to}::`)
    );
  };

  const itemsFiltrados = items.filter((entry) => {
    if ("section" in entry && !("to" in entry)) return true;
    const nav = entry as { to: string; label: string; icon: any };
    return !estaBloqueadoPorUsuario(nav.to, nav.label);
  });

  const claseEnlace = getClaseNavLink(estaColapsado);

  return (
    <>
      {abierto && (
        <div
          className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs z-40 lg:hidden transition-opacity duration-200 ease-smooth"
          onClick={onCerrar}
        />
      )}

      <aside
        className={cn(
          "fixed lg:sticky top-0 left-0 h-screen bg-slate-950/80 backdrop-blur-xl border-r border-white/10 text-slate-300 flex flex-col z-50 shadow-2xl",
          "transition-[width,transform] duration-200 ease-smooth",
          estaColapsado ? "w-64 lg:w-20" : "w-64",
          abierto ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        <div
          className={cn(
            "h-16 flex items-center border-b border-slate-800 shrink-0 transition-all duration-200 ease-smooth",
            estaColapsado ? "lg:justify-center lg:px-2 px-5 gap-3" : "justify-between px-4 gap-2"
          )}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center shrink-0 overflow-hidden p-1">
              <img
                src="/logo-flex.png"
                alt="Flex Americas"
                className="w-full h-full object-contain"
              />
            </div>
            <div
              className={cn(
                "leading-tight overflow-hidden transition-all duration-200 ease-smooth",
                estaColapsado ? "lg:w-0 lg:opacity-0" : "w-auto opacity-100"
              )}
            >
              <div className="font-bold text-white text-sm whitespace-nowrap">Tareas</div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500 whitespace-nowrap">
                Flex Film
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={manejarToggleColapso}
            aria-label={estaColapsado ? "Expandir menú lateral" : "Contraer menú lateral"}
            title={estaColapsado ? "Expandir menú lateral" : "Contraer menú lateral"}
            className={cn(
              "hidden lg:flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors shrink-0",
              estaColapsado && "lg:hidden"
            )}
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        {estaColapsado && (
          <div className="hidden lg:flex justify-center pt-2 pb-1 shrink-0">
            <button
              type="button"
              onClick={manejarToggleColapso}
              aria-label="Expandir menú lateral"
              title="Expandir menú lateral"
              className="flex items-center justify-center w-9 h-8 rounded-lg text-sky-300 bg-blue-600/15 hover:bg-blue-600/25 border border-sky-400/25 transition-colors"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {itemsFiltrados.map((it, idx) => {
            if ('section' in it && !('to' in it)) {
              return (
                <p
                  key={idx}
                  className={cn(
                    "px-3 pt-4 pb-1 text-[10px] uppercase tracking-wider text-slate-500 font-semibold whitespace-nowrap overflow-hidden transition-opacity duration-150",
                    estaColapsado && "lg:hidden"
                  )}
                  style={{ marginTop: idx === 0 ? '0' : '12px' }}
                >
                  {it.section}
                </p>
              );
            }
            const navItem = it as { to: string; label: string; icon: any };
            const Icon = navItem.icon;
            return (
              <NavLink
                key={navItem.to}
                to={navItem.to}
                end={navItem.to === "/supervisor" || navItem.to === "/operador"}
                title={estaColapsado ? navItem.label : undefined}
                onClick={onCerrar}
                onContextMenu={(e) => {
                  if (rolNormalizado === "admin") {
                    e.preventDefault();
                    const textoEnlace = (e.currentTarget.textContent || "").trim();
                    const hrefEnlace = e.currentTarget.getAttribute("href") || "";
                    const modKey = `${hrefEnlace}::${textoEnlace}`;
                    setMenuModulo({ abierto: true, x: e.clientX, y: e.clientY, key: modKey, label: textoEnlace || "Módulo" });
                  }
                }}
                className={claseEnlace}
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={cn(
                        "w-4 h-4 shrink-0 transition-[color,filter,transform] duration-200 ease-smooth",
                        isActive
                          ? "text-sky-300 drop-shadow-[0_0_8px_rgba(56,189,248,0.75)]"
                          : "text-slate-400 group-hover:text-sky-300"
                      )}
                    />
                    <span
                      className={cn(
                        "whitespace-nowrap overflow-hidden transition-all duration-150",
                        estaColapsado && "lg:w-0 lg:opacity-0"
                      )}
                    >
                      {navItem.label}
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}

          {puedeConfig && (
            <>
              <p
                className={cn(
                  "px-3 pt-6 pb-2 text-[10px] uppercase tracking-wider text-slate-500 font-semibold whitespace-nowrap overflow-hidden",
                  estaColapsado && "lg:hidden"
                )}
              >
                Sistema
              </p>
              <NavLink
                to="/supervisor/configuracion"
                title={estaColapsado ? "Configuración" : undefined}
                onClick={onCerrar}
                onContextMenu={(e) => {
                  if (rolNormalizado === "admin") {
                    e.preventDefault();
                    const textoEnlace = (e.currentTarget.textContent || "").trim();
                    const hrefEnlace = e.currentTarget.getAttribute("href") || "";
                    const modKey = `${hrefEnlace}::${textoEnlace}`;
                    setMenuModulo({ abierto: true, x: e.clientX, y: e.clientY, key: modKey, label: textoEnlace || "Módulo" });
                  }
                }}
                className={claseEnlace}
              >
                {({ isActive }) => (
                  <>
                    <Settings
                      className={cn(
                        "w-4 h-4 shrink-0 transition-[color,filter,transform] duration-200 ease-smooth",
                        isActive
                          ? "text-sky-300 drop-shadow-[0_0_8px_rgba(56,189,248,0.75)]"
                          : "text-slate-400 group-hover:text-sky-300"
                      )}
                    />
                    <span
                      className={cn(
                        "whitespace-nowrap overflow-hidden transition-all duration-150",
                        estaColapsado && "lg:w-0 lg:opacity-0"
                      )}
                    >
                      Configuración
                    </span>
                  </>
                )}
              </NavLink>
            </>
          )}
        </nav>

        <MenuPermisosModulo
          abierto={menuModulo.abierto}
          x={menuModulo.x}
          y={menuModulo.y}
          moduloKey={menuModulo.key}
          moduloLabel={menuModulo.label}
          onCerrar={() => setMenuModulo((prev) => ({ ...prev, abierto: false }))}
        />

        <div className="p-3 border-t border-slate-800 shrink-0">
          <div
            className={cn(
              "px-3 py-2 text-[11px] text-slate-500 whitespace-nowrap overflow-hidden",
              estaColapsado && "lg:px-0 lg:text-center"
            )}
          >
            {estaColapsado ? "v1.0" : "v1.0 · Producción"}
          </div>
        </div>
      </aside>
    </>
  );
}