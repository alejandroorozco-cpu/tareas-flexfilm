// src/features/scrap/hooks/useImpresionRemision.ts
import { useState } from "react";
import { toast } from "sonner";
import type { DatosRemision, TicketLinea } from "../types";
import { guardarRemisionYtickets, listarCorreos } from "../services/scrapService";
import { imprimirRemision, generarPDFCloudinary } from "../services/remisionTemplate";

// Usamos la URL de Apps Script que nos confirmaste que tiene permisos
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxkfG0UyXePxdd8u2UVLBmzdZObrv_R61CVndSFtqJJ4Z7qgQxEo_7flL-V7gbf6dY5/exec";

export function useImpresionRemision() {
  const [imprimiendo, setImprimiendo] = useState(false);

  async function guardarEImprimir(
    datos: DatosRemision, lineas: TicketLinea[], pesoNetoTotal: number, pesoBrutoTotal: number, creadoPor?: string, onExito?: () => void
  ) {
    if (lineas.some((l) => !l.codigo || !l.ticket_no)) {
      toast.error("Todos los tickets deben tener Código y No. de Ticket");
      return;
    }

    setImprimiendo(true);
    try {
      await guardarRemisionYtickets({
        remisionNo: datos.remision_no, lineas, pesoNetoTotal, pesoBrutoTotal,
        cajaNo: datos.caja_no, placasCaja: datos.placas_caja, conductor: datos.conductor,
        observaciones: datos.observaciones, creadoPor,
      });

      await imprimirRemision({ datos, lineas, pesoNetoTotal, pesoBrutoTotal });

      const correosDB = await listarCorreos();
      const correosDestino = correosDB.map(c => c.correo);

      if (correosDestino.length > 0) {
        toast.loading("Generando PDF 1:1 en Cloudinary...", { id: "pdf" });
        // Obtenemos la URL del PDF generado por Cloudinary
        const pdfUrl = await generarPDFCloudinary({ datos, lineas, pesoNetoTotal, pesoBrutoTotal });
        
        toast.loading("Enviando correo...", { id: "pdf" });
        
        // Usamos URLSearchParams que es más compatible con Apps Script
        const formData = new URLSearchParams();
        formData.append("correos", JSON.stringify(correosDestino));
        formData.append("remisionNo", datos.remision_no);
        formData.append("datosRemision", JSON.stringify(datos));
        formData.append("lineas", JSON.stringify(lineas));
        formData.append("pdfUrl", pdfUrl);

        await fetch(APPS_SCRIPT_URL, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: formData.toString()
        });
        
        toast.dismiss("pdf");
        toast.success("Correo enviado con PDF 1:1");
      }

      if (onExito) onExito();
    } catch (e: any) {
      toast.dismiss("pdf");
      toast.error("Error: " + e.message);
    } finally {
      setImprimiendo(false);
    }
  }

  return { imprimiendo, guardarEImprimir };
}
