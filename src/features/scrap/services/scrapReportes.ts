// src/features/scrap/services/scrapReportes.ts
import { supabase } from "@/lib/supabase";

export interface ReporteSemana {
  semana: string;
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
  const fechaLimite = new Date();
  fechaLimite.setDate(fechaLimite.getDate() - 30);

  // 1. Traer Materiales como respaldo solo para registros históricos anteriores a precio_unitario
  const { data: materiales } = await supabase.from("scrap_materiales").select("codigo, precio");
  const preciosMap: Record<string, number> = {};
  materiales?.forEach((m) => {
    preciosMap[m.codigo] = Number(m.precio) || 0;
  });

  // 2. Traer Tickets con Remisiones y su precio_unitario congelado
  const { data, error } = await supabase
    .from("scrap_tickets")
    .select(`
      ticket_no,
      codigo,
      descripcion,
      cantidad,
      peso_neto,
      peso_bruto,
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
    .order("creado_en", { referencedTable: "scrap_remisiones", ascending: false });

  if (error) throw error;

  const remisionesMap: Record<string, RemisionExcel> = {};
  const ticketsExcel: TicketExcel[] = [];

  const semanasMap: Record<string, ReporteSemana> = {};
  const codigosMap: Record<string, ReporteCodigo> = {};

  data.forEach((row: any) => {
    const remision = row.scrap_remisiones;
    const fecha = new Date(remision.creado_en);

    // Priorizar el precio congelado al momento de generar el ticket
    const precioCongelado = row.precio_unitario !== null && row.precio_unitario !== undefined
      ? Number(row.precio_unitario)
      : (preciosMap[row.codigo] || 0);

    const pesoNeto = Number(row.peso_neto) || 0;
    const totalIngreso = pesoNeto * precioCongelado;

    if (!remisionesMap[remision.remision_no]) {
      remisionesMap[remision.remision_no] = {
        remision_no: remision.remision_no,
        fecha: fecha.toLocaleDateString("es-MX") + " " + fecha.toLocaleTimeString("es-MX"),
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

    const dia = String(fecha.getDate()).padStart(2, "0");
    const mes = fecha.toLocaleString("es-MX", { month: "short" });
    const keySemana = `${dia} ${mes}`;

    if (!semanasMap[keySemana]) {
      semanasMap[keySemana] = { semana: keySemana, peso_neto: 0, ingresos: 0 };
    }
    semanasMap[keySemana].peso_neto += pesoNeto;
    semanasMap[keySemana].ingresos += totalIngreso;

    const cod = row.codigo || "SIN CÓDIGO";
    if (!codigosMap[cod]) {
      codigosMap[cod] = { codigo: cod, ingresos: 0 };
    }
    codigosMap[cod].ingresos += totalIngreso;
  });

  return {
    semanas: Object.values(semanasMap).reverse(),
    codigos: Object.values(codigosMap).sort((a, b) => b.ingresos - a.ingresos).slice(0, 5),
    excelData: {
      remisiones: Object.values(remisionesMap),
      tickets: ticketsExcel,
    }
  };
}