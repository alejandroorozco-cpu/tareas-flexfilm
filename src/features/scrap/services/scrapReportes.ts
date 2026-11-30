// src/features/scrap/services/scrapReportes.ts
import { supabase } from "@/lib/supabase";

export interface ReporteDiario {
  dia: string;
  peso_neto: number;
  ingresos: number;
}

export interface ReporteCodigo {
  codigo: string;
  ingresos: number;
}

export interface RemisionExcel {
  remision_no: string;
  fecha: string;
  caja_no: string;
  placas_caja: string;
  conductor: string;
  creado_por: string;
}

export interface TicketExcel {
  remision_no: string;
  ticket_no: string;
  codigo: string;
  descripcion: string;
  cantidad: number;
  peso_neto: number;
  precio_unitario: number;
  total_ingreso: number;
}

export interface RemisionTicketCombinadoExcel {
  remision_no: string;
  fecha_remision: string;
  consignatario: string;
  linea_transporte: string;
  caja_no: string;
  placas_caja: string;
  conductor: string;
  ticket_no: string;
  codigo: string;
  descripcion: string;
  tipo_operacion: string;
  cantidad: number;
  unidad: string;
  peso_neto: number;
  peso_bruto: number;
  precio_unitario: number;
  total_ingreso: number;
  creado_por: string;
}

export interface FiltroReporteFechas {
  fechaDesde?: string;
  fechaHasta?: string;
}

export async function obtenerDatosReporte(filtros?: FiltroReporteFechas) {
  const { data: agregados, error: rpcError } = await supabase.rpc("obtener_agregados_reporte_scrap", {
    p_dias: 30,
  });

  if (rpcError) throw rpcError;

  const diario: ReporteDiario[] = (agregados?.diario || []).map((d: any) => ({
    dia: d.dia,
    peso_neto: Number(d.peso_neto) || 0,
    ingresos: Number(d.ingresos) || 0,
  }));

  const codigos: ReporteCodigo[] = (agregados?.codigos || []).map((c: any) => ({
    codigo: c.codigo,
    ingresos: Number(c.ingresos) || 0,
  }));

  const { data: materiales } = await supabase
    .from("scrap_materiales")
    .select("codigo, precio, tipo_operacion");

  const preciosMap: Record<string, number> = {};
  const tipoOperacionMap: Record<string, string> = {};
  materiales?.forEach((m: any) => {
    const codKey = String(m.codigo || "").trim().toUpperCase();
    if (!codKey) return;
    preciosMap[codKey] = Number(m.precio) || 0;
    const opLimpia = String(m.tipo_operacion || "").trim().toUpperCase();
    if (opLimpia) {
      tipoOperacionMap[codKey] = opLimpia;
    }
  });

  let query = supabase
    .from("scrap_tickets")
    .select(`
      ticket_no,
      codigo,
      descripcion,
      cantidad,
      unidad,
      peso_neto,
      peso_bruto,
      precio_unitario,
      scrap_remisiones!inner (
        remision_no,
        creado_en,
        estado,
        caja_no,
        placas_caja,
        conductor,
        consignatario_nombre,
        linea_transporte,
        creado_por
      )
    `)
    .order("creado_en", { referencedTable: "scrap_remisiones", ascending: false })
    .range(0, 4999);

  if (filtros?.fechaDesde) {
    query = query.gte("scrap_remisiones.creado_en", `${filtros.fechaDesde}T00:00:00`);
  } else {
    const fechaLimite = new Date();
    fechaLimite.setDate(fechaLimite.getDate() - 30);
    query = query.gte("scrap_remisiones.creado_en", fechaLimite.toISOString());
  }

  if (filtros?.fechaHasta) {
    query = query.lte("scrap_remisiones.creado_en", `${filtros.fechaHasta}T23:59:59.999`);
  }

  const { data, error } = await query;
  if (error) throw error;

  const remisionesMap: Record<string, RemisionExcel> = {};
  const ticketsExcel: TicketExcel[] = [];
  const combinadosExcel: RemisionTicketCombinadoExcel[] = [];

  (data || []).forEach((row: any) => {
    const remision = row.scrap_remisiones;
    if (!remision || remision.estado === "CANCELADA") return;

    const fecha = new Date(remision.creado_en);
    const fechaTexto =
      fecha.toLocaleDateString("es-MX", { timeZone: "America/Mexico_City" }) +
      " " +
      fecha.toLocaleTimeString("es-MX", { timeZone: "America/Mexico_City" });

    const codTicket = String(row.codigo || "").trim().toUpperCase();

    const precioCongelado =
      row.precio_unitario !== null && row.precio_unitario !== undefined && Number(row.precio_unitario) > 0
        ? Number(row.precio_unitario)
        : preciosMap[codTicket] || 0;

    const pesoNeto = Number(row.peso_neto) || 0;
    const pesoBruto = Number(row.peso_bruto) || 0;
    const cantidad = Number(row.cantidad) || 0;
    const totalIngreso = pesoNeto * precioCongelado;
    const tipoOp = tipoOperacionMap[codTicket] || "SIN ESPECIFICAR";

    if (!remisionesMap[remision.remision_no]) {
      remisionesMap[remision.remision_no] = {
        remision_no: remision.remision_no,
        fecha: fechaTexto,
        caja_no: remision.caja_no || "",
        placas_caja: remision.placas_caja || "",
        conductor: remision.conductor || "",
        creado_por: remision.creado_por || "",
      };
    }

    ticketsExcel.push({
      remision_no: remision.remision_no,
      ticket_no: row.ticket_no,
      codigo: row.codigo,
      descripcion: row.descripcion,
      cantidad,
      peso_neto: pesoNeto,
      precio_unitario: precioCongelado,
      total_ingreso: totalIngreso,
    });

    combinadosExcel.push({
      remision_no: remision.remision_no,
      fecha_remision: fechaTexto,
      consignatario: remision.consignatario_nombre || "",
      linea_transporte: remision.linea_transporte || "",
      caja_no: remision.caja_no || "",
      placas_caja: remision.placas_caja || "",
      conductor: remision.conductor || "",
      ticket_no: row.ticket_no,
      codigo: row.codigo,
      descripcion: row.descripcion,
      tipo_operacion: tipoOp,
      cantidad,
      unidad: row.unidad || "KG",
      peso_neto: pesoNeto,
      peso_bruto: pesoBruto,
      precio_unitario: precioCongelado,
      total_ingreso: totalIngreso,
      creado_por: remision.creado_por || "",
    });
  });

  return {
    diario,
    codigos,
    excelData: {
      remisiones: Object.values(remisionesMap),
      tickets: ticketsExcel,
      combinados: combinadosExcel,
    },
  };
}