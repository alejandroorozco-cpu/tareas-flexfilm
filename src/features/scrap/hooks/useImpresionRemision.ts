// src/features/scrap/hooks/useImpresionRemision.ts
import { useState } from "react";
import { toast } from "sonner";
import type { DatosRemision, TicketLinea } from "../types";
import { guardarRemisionYtickets } from "../services/scrapService";
import { imprimirRemision } from "../services/remisionTemplate";

export function useImpresionRemision() {
  const [imprimiendo, setImprimiendo] = useState(false);

  async function guardarEImprimir(
    datos: DatosRemision,
    lineas: TicketLinea[],
    pesoNetoTotal: number,
    pesoBrutoTotal: number,
    creadoPor?: string,
    onExito?: () => void
  ) {
    if (lineas.some((l) => !l.codigo || !l.ticket_no)) {
      toast.error("Todos los tickets deben tener Código y No. de Ticket");
      return;
    }

    setImprimiendo(true);
    try {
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

      await imprimirRemision({
        datos,
        lineas,
        pesoNetoTotal,
        pesoBrutoTotal,
      });

      // Si todo salió bien, avisamos al componente
      if (onExito) onExito();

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
