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
} from "lucide-react";
import type { Rol } from "@/types";

export type NivelPermiso = "none" | "lectura" | "consulta" | "modificación";
export type OverridesPorUsuario = Record<string, Record<string, NivelPermiso>>;

export interface ModuloConfig {
  key: string;
  label: string;
  to: string;
  section: string;
  icon: any;
  rolesBase: Partial<Record<Rol, NivelPermiso>>;
}

const PESO_NIVEL: Record<NivelPermiso, number> = {
  none: 0,
  lectura: 1,
  consulta: 2,
  "modificación": 3,
};

export const MODULOS_CONFIG: ModuloConfig[] = [
  {
    key: "dashboard_supervisor",
    label: "Dashboard",
    to: "/supervisor",
    section: "PRINCIPAL",
    icon: LayoutDashboard,
    rolesBase: { admin: "modificación", supervisor: "modificación", comprador: "consulta" },
  },
  {
    key: "dashboard_operador",
    label: "Dashboard",
    to: "/operador",
    section: "PRINCIPAL",
    icon: LayoutDashboard,
    rolesBase: { operador: "modificación" },
  },
  {
    key: "entradas",
    label: "Registro de Entradas",
    to: "/supervisor/entradas",
    section: "ENTRADAS",
    icon: Package,
    rolesBase: { admin: "modificación", supervisor: "modificación" },
  },
  {
    key: "entrada_proveedores",
    label: "Entrada Proveedores (FO-005)",
    to: "/supervisor/entrada-proveedores",
    section: "ENTRADAS",
    icon: FileText,
    rolesBase: { admin: "modificación", supervisor: "modificación", operador: "lectura" },
  },
  {
    key: "consulta_historial",
    label: "Consultar Historial",
    to: "/supervisor/consulta",
    section: "ENTRADAS",
    icon: History,
    rolesBase: { admin: "consulta", supervisor: "consulta" },
  },
  {
    key: "stock",
    label: "Control de Stock",
    to: "/supervisor/stock",
    section: "INVENTARIO",
    icon: IconoStock,
    rolesBase: { admin: "modificación", supervisor: "modificación" },
  },
  {
    key: "empaque",
    label: "Material de Empaque",
    to: "/supervisor/empaque",
    section: "INVENTARIO",
    icon: IconoEmpaque,
    rolesBase: { admin: "modificación", supervisor: "modificación" },
  },
  {
    key: "vales_manuales_supervisor",
    label: "Vales Manuales",
    to: "/supervisor/vales-manuales",
    section: "INVENTARIO",
    icon: IconoVales,
    rolesBase: { admin: "modificación", supervisor: "modificación" },
  },
  {
    key: "bitacora_vales_supervisor",
    label: "Bitácora Vales",
    to: "/supervisor/bitacora-vales",
    section: "INVENTARIO",
    icon: IconoBitacora,
    rolesBase: { admin: "consulta", supervisor: "consulta" },
  },
  {
    key: "vales_manuales_operador",
    label: "Vales Manuales",
    to: "/operador/vales-manuales",
    section: "MÓDULOS",
    icon: IconoVales,
    rolesBase: { operador: "modificación" },
  },
  {
    key: "bitacora_vales_operador",
    label: "Bitácora Vales",
    to: "/operador/bitacora-vales",
    section: "MÓDULOS",
    icon: IconoBitacora,
    rolesBase: { operador: "lectura" },
  },
  {
    key: "gin",
    label: "Pendientes GIN",
    to: "/supervisor/gin",
    section: "GESTIÓN",
    icon: IconoGin,
    rolesBase: { admin: "modificación", supervisor: "modificación", comprador: "consulta" },
  },
  {
    key: "responsiva",
    label: "Carta Responsiva",
    to: "/supervisor/responsiva",
    section: "GESTIÓN",
    icon: IconoResp,
    rolesBase: { admin: "modificación", supervisor: "modificación" },
  },
  {
    key: "uniformes",
    label: "Entrega de Uniformes",
    to: "/supervisor/uniformes",
    section: "GESTIÓN",
    icon: IconoUnif,
    rolesBase: { admin: "modificación", supervisor: "modificación" },
  },
  {
    key: "turno",
    label: "Cambio de Turno",
    to: "/supervisor/turno",
    section: "GESTIÓN",
    icon: IconoTurno,
    rolesBase: { admin: "modificación", supervisor: "modificación" },
  },
  {
    key: "resumen",
    label: "Resumen",
    to: "/supervisor/resumen",
    section: "MÓDULOS",
    icon: Calendar,
    rolesBase: { admin: "consulta", supervisor: "consulta" },
  },
  {
    key: "tareas",
    label: "Tareas",
    to: "/supervisor/tareas",
    section: "MÓDULOS",
    icon: ClipboardList,
    rolesBase: { admin: "modificación", supervisor: "modificación" },
  },
  {
    key: "historial",
    label: "Historial",
    to: "/supervisor/historial",
    section: "MÓDULOS",
    icon: History,
    rolesBase: { admin: "consulta", supervisor: "consulta" },
  },
  {
    key: "historial_operador",
    label: "Historial",
    to: "/operador/historial",
    section: "MÓDULOS",
    icon: History,
    rolesBase: { operador: "lectura" },
  },
  {
    key: "incidencias",
    label: "Incidencias",
    to: "/supervisor/incidencias",
    section: "MÓDULOS",
    icon: AlertTriangle,
    rolesBase: { admin: "modificación", supervisor: "modificación" },
  },
  {
    key: "incidencias_operador",
    label: "Incidencias",
    to: "/operador/incidencias",
    section: "MÓDULOS",
    icon: AlertTriangle,
    rolesBase: { operador: "modificación" },
  },
  {
    key: "inventario",
    label: "Inventarios",
    to: "/supervisor/inventario",
    section: "MÓDULOS",
    icon: Package,
    rolesBase: { admin: "modificación", supervisor: "modificación" },
  },
  {
    key: "inventario_operador",
    label: "Mi inventario",
    to: "/operador/inventario",
    section: "MÓDULOS",
    icon: Package,
    rolesBase: { operador: "lectura" },
  },
  {
    key: "inventario_global",
    label: "Inventario general",
    to: "/supervisor/inventario-global",
    section: "MÓDULOS",
    icon: PackageSearch,
    rolesBase: { admin: "consulta", supervisor: "consulta" },
  },
  {
    key: "pedidos",
    label: "Pedidos",
    to: "/supervisor/pedidos",
    section: "MÓDULOS",
    icon: ShoppingCart,
    rolesBase: { admin: "modificación", supervisor: "modificación" },
  },
  {
    key: "pedidos_operador",
    label: "Pedidos",
    to: "/operador/pedidos",
    section: "MÓDULOS",
    icon: ShoppingCart,
    rolesBase: { operador: "modificación" },
  },
  {
    key: "compras",
    label: "Compras",
    to: "/supervisor/compras",
    section: "MÓDULOS",
    icon: ShoppingBag,
    rolesBase: { admin: "modificación", supervisor: "modificación", comprador: "modificación" },
  },
  {
    key: "scrap",
    label: "Scrap",
    to: "/supervisor/scrap",
    section: "MÓDULOS",
    icon: Trash2,
    rolesBase: { admin: "modificación", supervisor: "modificación", comprador: "consulta" },
  },
  {
    key: "rol_turnos",
    label: "Rol de Turnos",
    to: "/supervisor/rol-turnos",
    section: "MÓDULOS",
    icon: CalendarDays,
    rolesBase: { admin: "modificación", supervisor: "modificación", comprador: "lectura" },
  },
  {
    key: "auditoria",
    label: "Auditoría",
    to: "/supervisor/auditoria",
    section: "MÓDULOS",
    icon: ClipboardCheck,
    rolesBase: {
      admin: "modificación",
      auditor: "modificación",
      supervisor: "consulta",
      comprador: "lectura",
      auditado: "lectura",
    },
  },
  {
    key: "vacaciones",
    label: "Vacaciones",
    to: "/supervisor/vacaciones",
    section: "MÓDULOS",
    icon: CalendarDays,
    rolesBase: {
      admin: "modificación",
      supervisor: "modificación",
      operador: "lectura",
      comprador: "lectura",
      auditado: "lectura",
      auditor: "lectura",
    },
  },
  {
    key: "tiempo_extra",
    label: "Tiempo Extra",
    to: "/supervisor/tiempo-extra",
    section: "MÓDULOS",
    icon: FileText,
    rolesBase: { admin: "modificación", supervisor: "modificación" },
  },
  {
    key: "tiempo_extra_operador",
    label: "Tiempo Extra",
    to: "/operador/tiempo-extra",
    section: "MÓDULOS",
    icon: FileText,
    rolesBase: { operador: "lectura" },
  },
  {
    key: "equipos",
    label: "Equipos",
    to: "/supervisor/equipos",
    section: "MÓDULOS",
    icon: Scale,
    rolesBase: { admin: "modificación", supervisor: "modificación" },
  },
  {
    key: "equipos_operador",
    label: "Equipos",
    to: "/operador/equipos",
    section: "MÓDULOS",
    icon: Scale,
    rolesBase: { operador: "lectura" },
  },
  {
    key: "usuarios",
    label: "Usuarios",
    to: "/supervisor/usuarios",
    section: "MÓDULOS",
    icon: Users,
    rolesBase: { admin: "modificación", auditor: "consulta" },
  },
  {
    key: "configuracion",
    label: "Configuración",
    to: "/supervisor/configuracion",
    section: "SISTEMA",
    icon: Settings,
    rolesBase: { admin: "modificación" },
  },
];

const LS_OVERRIDES = "erp_permisos_modulos_usuario_v1";

export function leerOverridesUsuarios(): OverridesPorUsuario {
  try {
    const raw = localStorage.getItem(LS_OVERRIDES);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function guardarPermisoUsuarioModulo(
  usuarioId: string,
  moduloKey: string,
  nivel: NivelPermiso | null
): OverridesPorUsuario {
  const actual = leerOverridesUsuarios();
  const delUsuario = { ...(actual[usuarioId] || {}) };
  if (nivel === null) {
    delete delUsuario[moduloKey];
  } else {
    delUsuario[moduloKey] = nivel;
  }
  const siguiente: OverridesPorUsuario = { ...actual };
  if (Object.keys(delUsuario).length === 0) {
    delete siguiente[usuarioId];
  } else {
    siguiente[usuarioId] = delUsuario;
  }
  try {
    localStorage.setItem(LS_OVERRIDES, JSON.stringify(siguiente));
  } catch {
    // ignorar si localStorage no está disponible
  }
  return siguiente;
}

export function resolverNivelModulo(
  rol: string | undefined,
  moduloKey: string,
  usuarioId?: string,
  overrides?: OverridesPorUsuario
): NivelPermiso {
  const mapa = overrides ?? leerOverridesUsuarios();
  if (usuarioId && mapa[usuarioId] && mapa[usuarioId][moduloKey]) {
    return mapa[usuarioId][moduloKey];
  }
  const rolNorm = (rol || "").toString().toLowerCase() as Rol;
  const modulo = MODULOS_CONFIG.find((m) => m.key === moduloKey);
  return modulo?.rolesBase[rolNorm] ?? "none";
}

export function permisosDesdeNivel(nivel: NivelPermiso) {
  const peso = PESO_NIVEL[nivel] ?? 0;
  return {
    nivel,
    puedeVer: peso >= PESO_NIVEL.lectura,
    puedeConsultar: peso >= PESO_NIVEL.consulta,
    puedeModificar: peso >= PESO_NIVEL["modificación"],
  };
}