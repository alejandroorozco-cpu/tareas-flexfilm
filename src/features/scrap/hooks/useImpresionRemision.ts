// src/features/scrap/hooks/useImpresionRemision.ts
import { useState } from "react";
import { toast } from "sonner";
import type { DatosRemision, TicketLinea } from "../types";
import { guardarRemisionYtickets } from "../services/scrapService";
import { imprimirRemision } from "../services/remisionTemplate";

export function useImpresionRemision() {
  const [imprimiendo, setImprimiendo] = useState(false);

  /**
   * Guarda la remision en Supabase, luego inyecta los datos en el HTML y lo imprime.
   * Reemplaza la funcion guardarYImprimir() del original.
   */
  async function guardarEImprimir(
    datos: DatosRemision,
    lineas: TicketLinea[],
    pesoNetoTotal: number,
    pesoBrutoTotal: number,
    creadoPor?: string
  ) {
    // 1. Validacion
    if (lineas.some((l) => !l.codigo || !l.ticket_no)) {
      toast.error("Todos los tickets deben tener Código y No. de Ticket");
      return;
    }

    setImprimiendo(true);
    try {
      // 2. Guardar en DB
      await guardarRemisionYtickets({
        remisionNo: datos.remision_no,
        lineas,
        pesoNetoTotal,
        pesoBrutoTotal,
        cajaNo: datos.caja_no,
        placasCaja: datos.placas_caja,
        conductor: datos.conductor,
        observaciones: datos.observaciones,
        creadoPor,
      });

      // 3. Imprimir
      await imprimirRemision({
        datos,
        lineas,
        pesoNetoTotal,
        pesoBrutoTotal,
      });

    } catch (e: any) {
      toast.error("Error: " + e.message);
    } finally {
      setImprimiendo(false);
    }
  }

  return {
    imprimiendo,
    guardarEImprimir,
  };
}
