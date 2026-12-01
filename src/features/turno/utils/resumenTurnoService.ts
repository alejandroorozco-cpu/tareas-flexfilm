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

export interface MovimientoStockDetalle {
  codigo: string;
  cantidad: number;
  detalle: string;
  fecha: string;
}

export interface EntradaDetalleTurno {
  code: string;
  description: string;
  qty: number;
  gin: string;
  elaboradoPor: string;
  fecha: string;
}

export interface PendienteResueltoTurno {
  pen: string;
  gins: string;
  po: string;
  factura: string;
  fechaCierre: string;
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
    items: BitacoraResumenTurno[];
  };
  valesManuales: {
    cantidad: number;
    abiertos: number;
    cerrados: number;
    folios: string[];
    items: ValeResumenTurno[];
  };
  avanceInventario: {
    movimientos: number;
    cantidadTotal: number;
    codigos: string[];
    items: MovimientoStockDetalle[];
  };
  entradasRegistradas: {
    registros: number;
    cantidadTotal: number;
    codigos: string[];
    items: EntradaDetalleTurno[];
  };
  pendientesResueltos: {
    cantidad: number;
    folios: string[];
    items: PendienteResueltoTurno[];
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

  const [resVales, resBit, resStock, resEntradas, resGinPend, resGinResueltos] =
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
      supabase
        .from("historial_stock")
        .select("*")
        .gte("created_at", inicioIso)
        .lt("created_at", finIso),
      supabase
        .from("entradas_registros")
        .select('CODE, DESCRIPTION, QTY, GIN, "ELABORADO POR", created_at')
        .gte("created_at", inicioIso)
        .lt("created_at", finIso),
      supabase
        .from("gin_pendientes")
        .select("pen, estatus")
        .eq("estatus", "Pendiente"),
      supabase
        .from("gin_pendientes")
        .select("pen, gins, po, factura, fecha_cierre, estatus")
        .eq("estatus", "Cerrado")
        .gte("fecha_cierre", inicioIso)
        .lt("fecha_cierre", finIso),
    ]);

  const valesRows = !resVales.error && Array.isArray(resVales.data) ? resVales.data : [];
  const bitRows = !resBit.error && Array.isArray(resBit.data) ? resBit.data : [];
  const stockRows = !resStock.error && Array.isArray(resStock.data) ? resStock.data : [];
  const entradasRows =
    !resEntradas.error && Array.isArray(resEntradas.data) ? resEntradas.data : [];
  const ginPendRows =
    !resGinPend.error && Array.isArray(resGinPend.data) ? resGinPend.data : [];
  const ginResRows =
    !resGinResueltos.error && Array.isArray(resGinResueltos.data)
      ? resGinResueltos.data
      : [];

  const valesItems: ValeResumenTurno[] = valesRows.map((v: any) => ({
    id: Number(v.id),
    numero_vale: Number(v.numero_vale),
    nombre_empleado: String(v.nombre_empleado || ""),
    area: String(v.area || ""),
    linea: String(v.linea || ""),
    estado: v.estado === "Cerrado" ? "Cerrado" : "Abierto",
    creado_en: String(v.creado_en || ""),
  }));

  const bitItems: BitacoraResumenTurno[] = bitRows.map((b: any) => ({
    id: Number(b.id),
    numero_vale: Number(b.numero_vale),
    nombre_empleado: String(b.nombre_empleado || ""),
    area: String(b.area || ""),
    linea: String(b.linea || ""),
    estado: b.estado === "Atendido" ? "Atendido" : "Pendiente",
    creado_en: String(b.creado_en || ""),
  }));

  const atendidosItems = bitItems.filter((b) => b.estado === "Atendido");
  const pendientesBitItems = bitItems.filter((b) => b.estado !== "Atendido");

  let cantidadStock = 0;
  const codigosStockSet = new Set<string>();
  const stockItems: MovimientoStockDetalle[] = [];
  for (const row of stockRows as Array<Record<string, unknown>>) {
    const rawQty =
      row["cantidad_fisica"] ??
      row["cantidad"] ??
      row["quantity"] ??
      row["ajuste"] ??
      0;
    const num = Number(rawQty);
    const qtyAbs = !Number.isNaN(num) ? Math.abs(num) : 0;
    cantidadStock += qtyAbs;
    const code = String(row["code"] ?? row["item_code"] ?? "MOV").trim().toUpperCase();
    if (code) codigosStockSet.add(code);
    stockItems.push({
      codigo: code,
      cantidad: !Number.isNaN(num) ? num : 0,
      detalle: String(row["motivo"] ?? row["comentarios"] ?? row["ubicacion"] ?? ""),
      fecha: String(row["created_at"] ?? ""),
    });
  }

  let cantidadEntradas = 0;
  const codigosEntradasSet = new Set<string>();
  const entradasItems: EntradaDetalleTurno[] = [];
  for (const row of entradasRows as Array<Record<string, unknown>>) {
    const num = Number(row["QTY"] ?? 0);
    const qtyVal = !Number.isNaN(num) ? num : 0;
    cantidadEntradas += qtyVal;
    const code = String(row["CODE"] ?? "").trim().toUpperCase();
    if (code) codigosEntradasSet.add(code);
    entradasItems.push({
      code,
      description: String(row["DESCRIPTION"] ?? ""),
      qty: qtyVal,
      gin: String(row["GIN"] ?? ""),
      elaboradoPor: String(row["ELABORADO POR"] ?? ""),
      fecha: String(row["created_at"] ?? ""),
    });
  }

  const resueltosMapa = new Map<string, PendienteResueltoTurno>();
  for (const row of ginResRows as Array<Record<string, unknown>>) {
    const pen = String(row["pen"] ?? "").trim().toUpperCase();
    if (!pen || resueltosMapa.has(pen)) continue;
    resueltosMapa.set(pen, {
      pen,
      gins: String(row["gins"] ?? ""),
      po: String(row["po"] ?? ""),
      factura: String(row["factura"] ?? ""),
      fechaCierre: String(row["fecha_cierre"] ?? ""),
    });
  }
  const resueltosItems = Array.from(resueltosMapa.values());

  const foliosGin = Array.from(
    new Set(
      (ginPendRows as Array<{ pen?: string }>)
        .map((g) => (g.pen || "").trim().toUpperCase())
        .filter(Boolean)
    )
  );

  return {
    rangoLabel,
    valesAtendidos: {
      cantidad: atendidosItems.length,
      totalBitacora: bitItems.length,
      pendientesBitacora: pendientesBitItems.length,
      foliosAtendidos: atendidosItems.map((b) => `#${b.numero_vale}`).filter(Boolean),
      items: atendidosItems,
    },
    valesManuales: {
      cantidad: valesItems.length,
      abiertos: valesItems.filter((x) => x.estado === "Abierto").length,
      cerrados: valesItems.filter((x) => x.estado === "Cerrado").length,
      folios: valesItems.map((v) => `#${v.numero_vale}`).filter(Boolean),
      items: valesItems,
    },
    avanceInventario: {
      movimientos: stockItems.length,
      cantidadTotal: cantidadStock,
      codigos: Array.from(codigosStockSet),
      items: stockItems,
    },
    entradasRegistradas: {
      registros: entradasItems.length,
      cantidadTotal: cantidadEntradas,
      codigos: Array.from(codigosEntradasSet),
      items: entradasItems,
    },
    pendientesResueltos: {
      cantidad: resueltosItems.length,
      folios: resueltosItems.map((x) => x.pen),
      items: resueltosItems,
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