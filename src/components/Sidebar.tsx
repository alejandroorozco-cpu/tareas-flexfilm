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
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Rol } from "@/types";

interface Props {
  rol: Rol;
  abierto: boolean;
  onCerrar: () => void;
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
    { to: "/supervisor/consulta", label: "Consultar Historial", icon: History },
    { section: 'INVENTARIO' },
    { to: "/supervisor/stock", label: "Control de Stock", icon: IconoStock },
    { section: 'GESTIÓN GIN' },
    { to: "/supervisor/gin", label: "Pendientes GIN", icon: IconoGin },
    { section: 'GESTIÓN' },
    { to: "/supervisor/responsiva", label: "Carta Responsiva", icon: IconoResp },
    { to: "/supervisor/uniformes", label: "Entrega de Uniformes", icon: IconoUnif },
    { to: "/supervisor/turno", label: "Cambio de Turno", icon: IconoTurno },
    { section: 'MÓDULOS' },
    { to: "/supervisor/resumen", label: "Resumen", icon: Calendar },
    { to: "/supervisor/tareas", label: "Tareas", icon: ClipboardList },
    { to: "/supervisor/historial", label: "Historial", icon: History },
    { to: "/supervisor/incidencias", label: "Incidencias", icon: AlertTriangle },
    { to: "/supervisor/inventario", label: "Inventarios", icon: Package },
    { to: "/supervisor/inventario-global", label: "Inventario general", icon: PackageSearch },
    { to: "/supervisor/pedidos", label: "Pedidos", icon: ShoppingCart },
    { to: "/supervisor/compras", label: "Compras", icon: ShoppingBag },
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
    { to: "/supervisor/consulta", label: "Consultar Historial", icon: History },
    { section: 'INVENTARIO' },
    { to: "/supervisor/stock", label: "Control de Stock", icon: IconoStock },
    { section: 'GESTIÓN GIN' },
    { to: "/supervisor/gin", label: "Pendientes GIN", icon: IconoGin },
    { section: 'GESTIÓN' },
    { to: "/supervisor/responsiva", label: "Carta Responsiva", icon: IconoResp },
    { to: "/supervisor/uniformes", label: "Entrega de Uniformes", icon: IconoUnif },
    { to: "/supervisor/turno", label: "Cambio de Turno", icon: IconoTurno },
    { section: 'MÓDULOS' },
    { to: "/supervisor/resumen", label: "Resumen", icon: Calendar },
    { to: "/supervisor/tareas", label: "Tareas", icon: ClipboardList },
    { to: "/supervisor/historial", label: "Historial", icon: History },
    { to: "/supervisor/incidencias", label: "Incidencias", icon: AlertTriangle },
    { to: "/supervisor/inventario", label: "Inventarios", icon: Package },
    { to: "/supervisor/inventario-global", label: "Inventario general", icon: PackageSearch },
    { to: "/supervisor/pedidos", label: "Pedidos", icon: ShoppingCart },
    { to: "/supervisor/compras", label: "Compras", icon: ShoppingBag },
    { to: "/supervisor/auditoria", label: "Mis No Conformidades", icon: ClipboardCheck },
    { to: "/supervisor/vacaciones", label: "Vacaciones", icon: CalendarDays },
    { to: "/supervisor/tiempo-extra", label: "Tiempo Extra", icon: FileText },
    { to: "/supervisor/equipos", label: "Equipos", icon: Scale },
  ],
  operador: [
    { section: 'PRINCIPAL' },
    { to: "/operador", label: "Dashboard", icon: LayoutDashboard },
    { section: 'ENTRADAS' },
    { to: "/supervisor/entradas", label: "Registro de Entradas", icon: Package },
    { to: "/supervisor/consulta", label: "Consultar Historial", icon: History },
    { section: 'INVENTARIO' },
    { to: "/supervisor/stock", label: "Control de Stock", icon: IconoStock },
    { section: 'GESTIÓN GIN' },
    { to: "/supervisor/gin", label: "Pendientes GIN", icon: IconoGin },
    { section: 'GESTIÓN' },
    { to: "/supervisor/responsiva", label: "Carta Responsiva", icon: IconoResp },
    { to: "/supervisor/uniformes", label: "Entrega de Uniformes", icon: IconoUnif },
    { to: "/supervisor/turno", label: "Cambio de Turno", icon: IconoTurno },
    { section: 'MÓDULOS' },
    { to: "/operador/inventario", label: "Mi inventario", icon: Package },
    { to: "/operador/pedidos", label: "Pedidos", icon: ShoppingCart },
    { to: "/operador/tiempo-extra", label: "Tiempo Extra", icon: FileText },
    { to: "/operador/auditoria", label: "Mis No Conformidades", icon: ClipboardCheck },
    { to: "/operador/equipos", label: "Equipos", icon: Scale },
    { to: "/operador/historial", label: "Historial", icon: History },
    { to: "/operador/incidencias", label: "Incidencias", icon: AlertTriangle },
    { to: "/supervisor/vacaciones", label: "Vacaciones", icon: CalendarDays },
  ],
  comprador: [
    { section: 'PRINCIPAL' },
    { to: "/supervisor", label: "Dashboard", icon: LayoutDashboard },
    { section: 'ENTRADAS' },
    { to: "/supervisor/entradas", label: "Registro de Entradas", icon: Package },
    { to: "/supervisor/consulta", label: "Consultar Historial", icon: History },
    { section: 'INVENTARIO' },
    { to: "/supervisor/stock", label: "Control de Stock", icon: IconoStock },
    { section: 'GESTIÓN GIN' },
    { to: "/supervisor/gin", label: "Pendientes GIN", icon: IconoGin },
    { section: 'GESTIÓN' },
    { to: "/supervisor/responsiva", label: "Carta Responsiva", icon: IconoResp },
    { to: "/supervisor/uniformes", label: "Entrega de Uniformes", icon: IconoUnif },
    { to: "/supervisor/turno", label: "Cambio de Turno", icon: IconoTurno },
    { section: 'MÓDULOS' },
    { to: "/supervisor/compras", label: "Compras", icon: ShoppingBag },
    { to: "/supervisor/auditoria", label: "Mis No Conformidades", icon: ClipboardCheck },
    { to: "/supervisor/vacaciones", label: "Vacaciones", icon: CalendarDays },
  ],
  auditado: [
    { section: 'PRINCIPAL' },
    { to: "/supervisor/auditoria", label: "Mis No Conformidades", icon: ClipboardCheck },
    { section: 'ENTRADAS' },
    { to: "/supervisor/entradas", label: "Registro de Entradas", icon: Package },
    { to: "/supervisor/consulta", label: "Consultar Historial", icon: History },
    { section: 'GESTIÓN' },
    { to: "/supervisor/vacaciones", label: "Vacaciones", icon: CalendarDays },
  ],
  auditor: [
    { section: 'PRINCIPAL' },
    { to: "/supervisor/auditoria", label: "Auditoría", icon: ClipboardCheck },
    { section: 'ENTRADAS' },
    { to: "/supervisor/entradas", label: "Registro de Entradas", icon: Package },
    { to: "/supervisor/consulta", label: "Consultar Historial", icon: History },
    { section: 'INVENTARIO' },
    { to: "/supervisor/stock", label: "Control de Stock", icon: IconoStock },
    { section: 'GESTIÓN GIN' },
    { to: "/supervisor/gin", label: "Pendientes GIN", icon: IconoGin },
    { section: 'GESTIÓN' },
    { to: "/supervisor/responsiva", label: "Carta Responsiva", icon: IconoResp },
    { to: "/supervisor/uniformes", label: "Entrega de Uniformes", icon: IconoUnif },
    { to: "/supervisor/turno", label: "Cambio de Turno", icon: IconoTurno },
    { section: 'MÓDULOS' },
    { to: "/supervisor/vacaciones", label: "Vacaciones", icon: CalendarDays },
    { to: "/supervisor/usuarios", label: "Usuarios", icon: Users },
  ],
};

export function Sidebar({ rol, abierto, onCerrar }: Props) {
  const rolNormalizado = (rol || "").toString().toLowerCase() as Rol;
  const items = itemsPorRol[rolNormalizado] || [];

  const puedeConfig = rolNormalizado === "admin";

  return (
    <>
      {abierto && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden"
          onClick={onCerrar}
        />
      )}

      <aside
        className={cn(
          "fixed lg:sticky top-0 left-0 h-screen w-64 bg-slate-900 text-slate-300 flex flex-col z-50 transition-transform duration-200",
          abierto ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        <div className="h-16 flex items-center gap-3 px-5 border-b border-slate-800">
          <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center shrink-0 overflow-hidden p-1">
            <img
              src="/logo-flex.png"
              alt="Flex Americas"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="leading-tight">
            <div className="font-bold text-white text-sm">Tareas</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500">
              Flex Film
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {items.map((it, idx) => {
            if ('section' in it && !('to' in it)) {
              return (
                <p
                  key={idx}
                  className="px-3 pt-4 pb-1 text-[10px] uppercase tracking-wider text-slate-500 font-semibold"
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
                onClick={onCerrar}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all",
                    isActive
                      ? "bg-brand text-white shadow-lg shadow-brand/20"
                      : "text-slate-400 hover:bg-slate-800 hover:text-white"
                  )
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                {navItem.label}
              </NavLink>
            );
          })}

          {puedeConfig && (
            <>
              <p className="px-3 pt-6 pb-2 text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                Sistema
              </p>
              <NavLink
                to="/supervisor/configuracion"
                onClick={onCerrar}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all",
                    isActive
                      ? "bg-brand text-white shadow-lg shadow-brand/20"
                      : "text-slate-400 hover:bg-slate-800 hover:text-white"
                  )
                }
              >
                <Settings className="w-4 h-4" />
                Configuración
              </NavLink>
            </>
          )}
        </nav>

        <div className="p-3 border-t border-slate-800">
          <div className="px-3 py-2 text-[11px] text-slate-500">
            v1.0 · Producción
          </div>
        </div>
      </aside>
    </>
  );
}