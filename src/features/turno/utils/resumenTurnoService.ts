import { supabase } from "../../../lib/supabase";
import type { TipoTurno } from "./turnoSupabaseService";

export interface ValeResumenTurno {
  id: number;
  numero_vale: number;
  nombre_empleado: string;
  area: string;
  linea: string;
  estado: "Abierto" | "Cerrado";
  creado_en: string;
}

export interface BitacoraResumenTurno {
  id: number;
  numero_vale: number;
  nombre_empleado: string;
  area: string;
  linea: string;
  estado: "Pendiente" | "Atendido";
  creado_en: string;
}

export interface ResumenValesBitacoraTurno {
  rangoLabel: string;
  vales: {
    total: number;
    abiertos: number;
    cerrados: number;
    items: ValeResumenTurno[];
  };
  bitacora: {
    total: number;
    pendientes: number;
    atendidos: number;
    items: BitacoraResumenTurno[];
  };
}

export function obtenerRangoHorarioTurno(
  turno: TipoTurno,
  referencia = new Date()
): { inicioIso: string; finIso: string; rangoLabel: string } {
  const base = new Date(referencia);
  const y = base.getFullYear();
  const m = base.getMonth();
  const d = base.getDate();

  if (turno === "matutino") {
    return {
      inicioIso: new Date(y, m, d, 7, 0, 0, 0).toISOString(),
      finIso: new Date(y, m, d, 15, 0, 0, 0).toISOString(),
      rangoLabel: "07:00 - 15:00",
    };
  }

  if (turno === "vespertino") {
    return {
      inicioIso: new Date(y, m, d, 15, 0, 0, 0).toISOString(),
      finIso: new Date(y, m, d, 23, 0, 0, 0).toISOString(),
      rangoLabel: "15:00 - 23:00",
    };
  }

  const diaInicio = base.getHours() < 7 ? d - 1 : d;
  return {
    inicioIso: new Date(y, m, diaInicio, 23, 0, 0, 0).toISOString(),
    finIso: new Date(y, m, diaInicio + 1, 7, 0, 0, 0).toISOString(),
    rangoLabel: "23:00 - 07:00",
  };
}

export async function obtenerResumenValesBitacoraTurno(
  turno: TipoTurno
): Promise<ResumenValesBitacoraTurno> {
  const { inicioIso, finIso, rangoLabel } = obtenerRangoHorarioTurno(turno);

  const [{ data: valesData, error: valesErr }, { data: bitData, error: bitErr }] =
    await Promise.all([
      supabase
        .from("vales_manuales_registros")
        .select("id, numero_vale, nombre_empleado, area, linea, estado, creado_en")
        .gte("creado_en", inicioIso)
        .lt("creado_en", finIso)
        .order("id", { ascending: false }),
      supabase
        .from("vales_manuales_bitacora")
        .select("id, numero_vale, nombre_empleado, area, linea, estado, creado_en")
        .gte("creado_en", inicioIso)
        .lt("creado_en", finIso)
        .order("id", { ascending: false }),
    ]);

  if (valesErr) throw new Error(valesErr.message);
  if (bitErr) throw new Error(bitErr.message);

  const valesItems: ValeResumenTurno[] = (valesData || []).map((v: any) => ({
    id: Number(v.id),
    numero_vale: Number(v.numero_vale),
    nombre_empleado: String(v.nombre_empleado || ""),
    area: String(v.area || ""),
    linea: String(v.linea || ""),
    estado: v.estado === "Cerrado" ? "Cerrado" : "Abierto",
    creado_en: String(v.creado_en || ""),
  }));

  const bitItems: BitacoraResumenTurno[] = (bitData || []).map((b: any) => ({
    id: Number(b.id),
    numero_vale: Number(b.numero_vale),
    nombre_empleado: String(b.nombre_empleado || ""),
    area: String(b.area || ""),
    linea: String(b.linea || ""),
    estado: b.estado === "Atendido" ? "Atendido" : "Pendiente",
    creado_en: String(b.creado_en || ""),
  }));

  return {
    rangoLabel,
    vales: {
      total: valesItems.length,
      abiertos: valesItems.filter((x) => x.estado === "Abierto").length,
      cerrados: valesItems.filter((x) => x.estado === "Cerrado").length,
      items: valesItems,
    },
    bitacora: {
      total: bitItems.length,
      pendientes: bitItems.filter((x) => x.estado === "Pendiente").length,
      atendidos: bitItems.filter((x) => x.estado === "Atendido").length,
      items: bitItems,
    },
  };
}
export function formatearResumenPaseTurno(resumen: ResumenValesBitacoraTurno): string {
  const foliosBitacora = resumen.bitacora.items
    .slice(0, 10)
    .map((b) => `#${b.numero_vale}(${b.estado === "Atendido" ? "OK" : "PEND"})`)
    .join(", ");

  const foliosVales = resumen.vales.items
    .slice(0, 10)
    .map((v) => `#${v.numero_vale}(${v.estado === "Cerrado" ? "CER" : "ABI"})`)
    .join(", ");

  const parteVales = `Vales: ${resumen.vales.total} (Abiertos: ${resumen.vales.abiertos}, Cerrados: ${resumen.vales.cerrados})${foliosVales ? ` [${foliosVales}]` : ""}`;
  const parteBit = `Bitacora: ${resumen.bitacora.total} (Pendientes: ${resumen.bitacora.pendientes}, Atendidos: ${resumen.bitacora.atendidos})${foliosBitacora ? ` [${foliosBitacora}]` : ""}`;

  return `[VALES/BITACORA ${resumen.rangoLabel}] ${parteVales} | ${parteBit}`;
}