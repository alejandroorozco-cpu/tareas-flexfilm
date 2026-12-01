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

export interface ReporteCompletoTurno {
  rangoLabel: string;
  valesAtendidos: {
    cantidad: number;
    totalBitacora: number;
    pendientesBitacora: number;
    foliosAtendidos: string[];
  };
  valesManuales: {
    cantidad: number;
    abiertos: number;
    cerrados: number;
    folios: string[];
  };
  avanceInventario: {
    movimientos: number;
    cantidadTotal: number;
    codigos: string[];
  };
  entradasRegistradas: {
    registros: number;
    cantidadTotal: number;
    codigos: string[];
  };
  pendientesEnviados: {
    foliosGinPendientes: string[];
    totalFoliosGin: number;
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
  turno: TipoTurno,
  referencia = new Date()
): Promise<ResumenValesBitacoraTurno> {
  const { inicioIso, finIso, rangoLabel } = obtenerRangoHorarioTurno(turno, referencia);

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

export async function obtenerReporteCompletoTurno(
  turno: TipoTurno,
  referencia = new Date()
): Promise<ReporteCompletoTurno> {
  const { inicioIso, finIso, rangoLabel } = obtenerRangoHorarioTurno(turno, referencia);

  const [resVales, resBit, resStock, resEntradas, resGin] = await Promise.all([
    supabase
      .from("vales_manuales_registros")
      .select("numero_vale, estado")
      .gte("creado_en", inicioIso)
      .lt("creado_en", finIso),
    supabase
      .from("vales_manuales_bitacora")
      .select("numero_vale, estado")
      .gte("creado_en", inicioIso)
      .lt("creado_en", finIso),
    supabase
      .from("historial_stock")
      .select("*")
      .gte("created_at", inicioIso)
      .lt("created_at", finIso),
    supabase
      .from("entradas_registros")
      .select('CODE, QTY, "ELABORADO POR", created_at')
      .gte("created_at", inicioIso)
      .lt("created_at", finIso),
    supabase
      .from("gin_pendientes")
      .select("pen, estatus")
      .eq("estatus", "Pendiente"),
  ]);

  const valesRows = !resVales.error && Array.isArray(resVales.data) ? resVales.data : [];
  const bitRows = !resBit.error && Array.isArray(resBit.data) ? resBit.data : [];
  const stockRows = !resStock.error && Array.isArray(resStock.data) ? resStock.data : [];
  const entradasRows =
    !resEntradas.error && Array.isArray(resEntradas.data) ? resEntradas.data : [];
  const ginRows = !resGin.error && Array.isArray(resGin.data) ? resGin.data : [];

  const atendidosItems = bitRows.filter((b: any) => b.estado === "Atendido");
  const pendientesItems = bitRows.filter((b: any) => b.estado !== "Atendido");

  let cantidadStock = 0;
  const codigosStockSet = new Set<string>();
  for (const row of stockRows as Array<Record<string, unknown>>) {
    const rawQty =
      row["cantidad_fisica"] ??
      row["cantidad"] ??
      row["quantity"] ??
      row["ajuste"] ??
      0;
    const num = Number(rawQty);
    if (!Number.isNaN(num)) cantidadStock += Math.abs(num);
    const code = String(row["code"] ?? row["item_code"] ?? "").trim().toUpperCase();
    if (code) codigosStockSet.add(code);
  }

  let cantidadEntradas = 0;
  const codigosEntradasSet = new Set<string>();
  for (const row of entradasRows as Array<Record<string, unknown>>) {
    const num = Number(row["QTY"] ?? 0);
    if (!Number.isNaN(num)) cantidadEntradas += num;
    const code = String(row["CODE"] ?? "").trim().toUpperCase();
    if (code) codigosEntradasSet.add(code);
  }

  const foliosGin = Array.from(
    new Set(
      (ginRows as Array<{ pen?: string }>)
        .map((g) => (g.pen || "").trim().toUpperCase())
        .filter(Boolean)
    )
  );

  return {
    rangoLabel,
    valesAtendidos: {
      cantidad: atendidosItems.length,
      totalBitacora: bitRows.length,
      pendientesBitacora: pendientesItems.length,
      foliosAtendidos: atendidosItems
        .map((b: any) => `#${b.numero_vale}`)
        .filter(Boolean),
    },
    valesManuales: {
      cantidad: valesRows.length,
      abiertos: valesRows.filter((v: any) => v.estado !== "Cerrado").length,
      cerrados: valesRows.filter((v: any) => v.estado === "Cerrado").length,
      folios: valesRows.map((v: any) => `#${v.numero_vale}`).filter(Boolean),
    },
    avanceInventario: {
      movimientos: stockRows.length,
      cantidadTotal: cantidadStock,
      codigos: Array.from(codigosStockSet),
    },
    entradasRegistradas: {
      registros: entradasRows.length,
      cantidadTotal: cantidadEntradas,
      codigos: Array.from(codigosEntradasSet),
    },
    pendientesEnviados: {
      foliosGinPendientes: foliosGin,
      totalFoliosGin: foliosGin.length,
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