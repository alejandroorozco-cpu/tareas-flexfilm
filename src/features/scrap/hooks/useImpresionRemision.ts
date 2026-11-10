// src/features/scrap/hooks/useImpresionRemision.ts
import { useState } from "react";
import { toast } from "sonner";
import type { DatosRemision, TicketLinea } from "../types";
import { guardarRemisionYtickets, listarCorreos } from "../services/scrapService";
import { imprimirRemision } from "../services/remisionTemplate";

// URL DE TU APPS SCRIPT
const APPS_SCRIPT_URL = "https://script.google.com/a/macros/flexfilm.com/s/AKfycbxkfG0UyXePxdd8u2UVLBmzdZObrv_R61CVndSFtqJJ4Z7qgQxEo_7flL-V7gbf6dY5/exec";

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
      // 1. Guardar en DB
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

      // 2. Imprimir
      await imprimirRemision({ datos, lineas, pesoNetoTotal, pesoBrutoTotal });

      // 3. Enviar Correo (silencioso si falla)
      try {
        const correosDB = await listarCorreos();
        const correosDestino = correosDB.map(c => c.correo);

        if (correosDestino.length > 0) {
          await fetch(APPS_SCRIPT_URL, {
            method: "POST",
            mode: "no-cors", // Necesario para evitar errores de CORS con Apps Script
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              correos: correosDestino,
              remisionNo: datos.remision_no,
              datosRemision: datos
            })
          });
          toast.success("Correo enviado a los destinatarios");
        }
      } catch (emailError) {
        console.error("Error enviando correo", emailError);
        // No lanzamos error para no detener el flujo principal
      }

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
