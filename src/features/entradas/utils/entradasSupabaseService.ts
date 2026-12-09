import { supabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/authStore";
import type { FilaGuardado } from "./types";

export const ENCABEZADOS_ENTRADAS: string[] = [
  "Fecha",
  "PR",
  "P.O",
  "SUPPLIER",
  "FACTURA",
  "FECHA DE FAC.",
  "CODE",
  "DESCRIPTION",
  "QTY",
  "UOM",
  "GATE ENTRY",
  "GIN",
  "BUYER",
  "USER",
  "LOCATION",
  "COMMENTS",
  "ELABORADO POR",
  "RGP.",
  "ID",
];

export interface CambiosHistorialSupabase {
  gateEntry?: string;
  gin?: string;
  ubicacion?: string;
  comentarios?: string;
  elaboradoPor?: string;
  rgp?: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizarUuidSeguro(valor?: string | null): string | null {
  const limpio = (valor ?? "").toString().trim();
  if (!limpio) return null;
  return UUID_REGEX.test(limpio) ? limpio : null;
}

export function generarEntryIdEntradas(indice = 0): string {
  const stamp = Date.now();
  const suffix = Math.floor(10 + Math.random() * 89);
  return `ENT-${stamp}-${suffix}${indice > 0 ? `-${indice + 1}` : ""}`;
}

export function formatoFechaTampicoISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Matamoros",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export async function guardarEntradasEnSupabase(
  rows: FilaGuardado[],
  poNumber: string,
  buyer: string,
  supplier: string
): Promise<{ success: boolean; sheetIds: string[]; error?: string }> {
  if (!rows.length) return { success: true, sheetIds: [] };

  const usuarioActual = useAuthStore.getState().usuario;
  const uidValido = normalizarUuidSeguro(usuarioActual?.uid);

  const fechaHoy = formatoFechaTampicoISO();
  const sheetIds: string[] = [];

  const payloads = rows.map((r, idx) => {
    const entryId = generarEntryIdEntradas(idx);
    sheetIds.push(entryId);
    const poVal = (r.po || poNumber || "").toString().trim().toUpperCase();
    const buyerVal = (r.buyer || buyer || "").toString().trim().toUpperCase();
    const supplierVal = (r.supplier || supplier || "").toString().trim().toUpperCase();
    const rgpVal = (((r as unknown as Record<string, unknown>)["rgp"] ?? r.rgp ?? "") as string)
      .toString()
      .trim()
      .toUpperCase();

    return {
      user_id: uidValido,
      sheet_id: entryId,
      Fecha: fechaHoy,
      PR: (r.pr || "").toString().trim().toUpperCase(),
      "P.O": poVal,
      SUPPLIER: supplierVal,
      FACTURA: (r.factura || "").toString().trim().toUpperCase(),
      "FECHA DE FAC.": (r.fechaFactura || fechaHoy).toString().trim(),
      CODE: (r.code || "").toString().trim().toUpperCase(),
      DESCRIPTION: (r.description || "").toString().trim(),
      QTY: Number(r.qty) || 0,
      UOM: (r.uom || "").toString().trim().toUpperCase(),
      "GATE ENTRY": (r.gateEntry || "").toString().trim().toUpperCase(),
      GIN: (r.gin || "").toString().trim().toUpperCase(),
      BUYER: buyerVal,
      USER: (r.user || "").toString().trim().toUpperCase(),
      LOCATION: (r.ubicacion || "").toString().trim().toUpperCase(),
      COMMENTS: (r.comentarios || "").toString().trim().toUpperCase(),
      "ELABORADO POR": (r.elaboradoPor || "").toString().trim().toUpperCase(),
      "RGP.": rgpVal,
      ID: entryId,
    };
  });

  const { error } = await supabase.from("entradas_registros").insert(payloads);
  if (error) {
    return { success: false, sheetIds: [], error: error.message };
  }

  return { success: true, sheetIds };
}

function mapFilaSupabaseToRow(reg: Record<string, unknown>): string[] {
  const idVal = String(reg["ID"] ?? reg["sheet_id"] ?? "").trim();
  const rgpVal = String(reg["RGP."] ?? "").trim();
  const qtyRaw = reg["QTY"];
  const qtyStr = qtyRaw === null || qtyRaw === undefined ? "" : String(qtyRaw);

  return [
    String(reg["Fecha"] ?? ""),
    String(reg["PR"] ?? ""),
    String(reg["P.O"] ?? ""),
    String(reg["SUPPLIER"] ?? ""),
    String(reg["FACTURA"] ?? ""),
    String(reg["FECHA DE FAC."] ?? ""),
    String(reg["CODE"] ?? ""),
    String(reg["DESCRIPTION"] ?? ""),
    qtyStr,
    String(reg["UOM"] ?? ""),
    String(reg["GATE ENTRY"] ?? ""),
    String(reg["GIN"] ?? ""),
    String(reg["BUYER"] ?? ""),
    String(reg["USER"] ?? ""),
    String(reg["LOCATION"] ?? ""),
    String(reg["COMMENTS"] ?? ""),
    String(reg["ELABORADO POR"] ?? ""),
    rgpVal,
    idVal,
  ];
}

export async function consultarHistorialEnSupabase(
  termino: string,
  colIndex: string
): Promise<{ success: boolean; headers: string[]; rows: string[][]; error?: string }> {
  const termClean = termino.trim();
  const idx = parseInt(colIndex, 10);
  const colName =
    !isNaN(idx) && idx >= 0 && idx < ENCABEZADOS_ENTRADAS.length
      ? ENCABEZADOS_ENTRADAS[idx]
      : null;

  let query = supabase
    .from("entradas_registros")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);

  if (termClean) {
    if (colName === "QTY") {
      const num = Number(termClean);
      if (!isNaN(num)) {
        query = query.eq("QTY", num);
      } else {
        query = query.ilike("DESCRIPTION", `%${termClean}%`);
      }
    } else if (colName === "GIN") {
      query = query.ilike("GIN", `%${termClean}%`);
    } else if (colName) {
      const colFiltro = colName.includes(".") ? `"${colName}"` : colName;
      query = query.ilike(colFiltro, `%${termClean}%`);
    } else {
      query = query.or(
        `sheet_id.ilike.%${termClean}%,"ID".ilike.%${termClean}%,"P.O".ilike.%${termClean}%,"CODE".ilike.%${termClean}%,"GIN".ilike.%${termClean}%,"FACTURA".ilike.%${termClean}%,"RGP.".ilike.%${termClean}%`
      );
    }
  }

  const { data, error } = await query;
  if (error) {
    return { success: false, headers: ENCABEZADOS_ENTRADAS, rows: [], error: error.message };
  }

  const lista = Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
  return {
    success: true,
    headers: ENCABEZADOS_ENTRADAS,
    rows: lista.map(mapFilaSupabaseToRow),
  };
}

export async function actualizarEntradaEnSupabase(
  entryId: string,
  cambios: CambiosHistorialSupabase
): Promise<{ success: boolean; error?: string }> {
  const idClean = entryId.trim();
  if (!idClean) return { success: false, error: "Registro sin ID" };

  const patch: Record<string, unknown> = {};
  if (cambios.gateEntry !== undefined) patch["GATE ENTRY"] = (cambios.gateEntry || "").toUpperCase();
  if (cambios.gin !== undefined) patch["GIN"] = (cambios.gin || "").toUpperCase();
  if (cambios.ubicacion !== undefined) patch["LOCATION"] = (cambios.ubicacion || "").toUpperCase();
  if (cambios.comentarios !== undefined) patch["COMMENTS"] = (cambios.comentarios || "").toUpperCase();
  if (cambios.elaboradoPor !== undefined) patch["ELABORADO POR"] = (cambios.elaboradoPor || "").toUpperCase();
  if (cambios.rgp !== undefined) patch["RGP."] = (cambios.rgp || "").trim().toUpperCase();

  const { error } = await supabase
    .from("entradas_registros")
    .update(patch)
    .or(`"ID".eq.${idClean},sheet_id.eq.${idClean}`);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function eliminarEntradaEnSupabase(
  entryId: string
): Promise<{ success: boolean; error?: string }> {
  const idClean = entryId.trim();
  if (!idClean) return { success: false, error: "Registro sin ID" };

  const { error } = await supabase
    .from("entradas_registros")
    .delete()
    .or(`"ID".eq.${idClean},sheet_id.eq.${idClean}`);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function consultarHistorialPorRangoEnSupabase(
  fechaDesde: string,
  fechaHasta: string,
  termino = "",
  colIndex = ""
): Promise<{ success: boolean; headers: string[]; rows: string[][]; error?: string }> {
  const desde = fechaDesde.trim();
  const hasta = fechaHasta.trim();
  if (!desde || !hasta) {
    return { success: false, headers: ENCABEZADOS_ENTRADAS, rows: [], error: "Selecciona fecha inicial y final" };
  }
  if (desde > hasta) {
    return { success: false, headers: ENCABEZADOS_ENTRADAS, rows: [], error: "La fecha inicial no puede ser mayor que la final" };
  }

  let query = supabase
    .from("entradas_registros")
    .select("*")
    .gte("Fecha", desde)
    .lte("Fecha", hasta)
    .order("Fecha", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(2000);

  const termClean = termino.trim();
  const idx = parseInt(colIndex, 10);
  const colName =
    !isNaN(idx) && idx >= 0 && idx < ENCABEZADOS_ENTRADAS.length
      ? ENCABEZADOS_ENTRADAS[idx]
      : null;

  if (termClean && colName && colName !== "Fecha") {
    if (colName === "QTY") {
      const num = Number(termClean);
      if (!isNaN(num)) {
        query = query.eq("QTY", num);
      }
    } else {
      query = query.ilike(colName, `%${termClean}%`);
    }
  }

  const { data, error } = await query;
  if (error) {
    return { success: false, headers: ENCABEZADOS_ENTRADAS, rows: [], error: error.message };
  }

  const lista = Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
  return {
    success: true,
    headers: ENCABEZADOS_ENTRADAS,
    rows: lista.map(mapFilaSupabaseToRow),
  };
}

export function descargarHistorialCSV(
  headers: string[],
  rows: string[][],
  fechaDesde: string,
  fechaHasta: string
): void {
  const escaparCelda = (val: string): string => {
    const limpio = String(val ?? "").replace(/"/g, '""');
    return `"${limpio}"`;
  };

  const lineas = [
    headers.map(escaparCelda).join(","),
    ...rows.map((fila) => headers.map((_, idx) => escaparCelda(fila[idx] ?? "")).join(",")),
  ];

  const bom = "\uFEFF";
  const blob = new Blob([bom + lineas.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = `historial_entradas_${fechaDesde}_a_${fechaHasta}.csv`;
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
  URL.revokeObjectURL(url);
}