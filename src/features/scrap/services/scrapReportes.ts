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

export async function obtenerDatosReporte() {
  // 1. Obtener agregados calculados directamente en PostgreSQL (sin límite de 1,000 filas)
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

  // 2. Obtener detalle paginado hasta 5,000 registros para exportación Excel
  const fechaLimite = new Date();
  fechaLimite.setDate(fechaLimite.getDate() - 30);

  const { data: materiales } = await supabase.from("scrap_materiales").select("codigo, precio");
  const preciosMap: Record<string, number> = {};
  materiales?.forEach((m) => {
    preciosMap[m.codigo] = Number(m.precio) || 0;
  });

  const { data, error } = await supabase
    .from("scrap_tickets")
    .select(`
      ticket_no,
      codigo,
      descripcion,
      cantidad,
      peso_neto,
      precio_unitario,
      scrap_remisiones!inner ( 
        remision_no,
        creado_en,
        caja_no,
        placas_caja,
        conductor,
        creado_por
      )
    `)
    .gte("scrap_remisiones.creado_en", fechaLimite.toISOString())
    .order("creado_en", { referencedTable: "scrap_remisiones", ascending: false })
    .range(0, 4999);

  if (error) throw error;

  const remisionesMap: Record<string, RemisionExcel> = {};
  const ticketsExcel: TicketExcel[] = [];

  data.forEach((row: any) => {
    const remision = row.scrap_remisiones;
    const fecha = new Date(remision.creado_en);

    const precioCongelado =
      row.precio_unitario !== null && row.precio_unitario !== undefined && Number(row.precio_unitario) > 0
        ? Number(row.precio_unitario)
        : preciosMap[row.codigo] || 0;

    const pesoNeto = Number(row.peso_neto) || 0;
    const totalIngreso = pesoNeto * precioCongelado;

    if (!remisionesMap[remision.remision_no]) {
      remisionesMap[remision.remision_no] = {
        remision_no: remision.remision_no,
        fecha:
          fecha.toLocaleDateString("es-MX", { timeZone: "America/Mexico_City" }) +
          " " +
          fecha.toLocaleTimeString("es-MX", { timeZone: "America/Mexico_City" }),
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
      cantidad: Number(row.cantidad) || 0,
      peso_neto: pesoNeto,
      precio_unitario: precioCongelado,
      total_ingreso: totalIngreso,
    });
  });

  return {
    diario,
    codigos,
    excelData: {
      remisiones: Object.values(remisionesMap),
      tickets: ticketsExcel,
    },
  };
}