// src/features/scrap/hooks/useImpresionRemision.ts
import { useState } from "react";
import { toast } from "sonner";
import type { DatosRemision, TicketLinea } from "../types";
import { guardarRemisionYtickets, listarCorreos } from "../services/scrapService";
import { imprimirRemision, generarPDFCloudinary } from "../services/remisionTemplate";

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxkfG0UyXePxdd8u2UVLBmzdZObrv_R61CVndSFtqJJ4Z7qgQxEo_7flL-V7gbf6dY5/exec";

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
    if (lineas.length === 0) {
      toast.error("Agrega al menos un ticket a la remisión");
      return;
    }

    for (const l of lineas) {
      if (!l.codigo.trim() || !l.ticket_no.trim()) {
        toast.error("Todos los tickets deben tener Código y No. de Ticket");
        return;
      }
      const pNeto = Number(l.peso_neto) || 0;
      const pBruto = Number(l.peso_bruto) || 0;
      if (pNeto <= 0) {
        toast.error(`El peso neto del ticket ${l.ticket_no} debe ser mayor a 0`);
        return;
      }
      if (pBruto < pNeto) {
        toast.error(`El peso bruto no puede ser menor al peso neto en el ticket ${l.ticket_no}`);
        return;
      }
    }

    setImprimiendo(true);
    let datosOficiales: DatosRemision;

    try {
      // 1. Transacción atómica en Supabase (genera folio definitivo y congela precios)
      const remisionGuardada = await guardarRemisionYtickets({
        lineas,
        pesoNetoTotal,
        pesoBrutoTotal,
        cajaNo: datos.caja_no,
        placasCaja: datos.placas_caja,
        conductor: datos.conductor,
        observaciones: datos.observaciones,
        creadoPor,
      });

      datosOficiales = {
        ...datos,
        remision_no: remisionGuardada.remision_no,
      };

      toast.success(`Remisión ${datosOficiales.remision_no} guardada correctamente`);

      // Limpiamos el formulario y recargamos folio de inmediato para evitar duplicados
      if (onExito) onExito();
    } catch (e: any) {
      toast.error("No se pudo guardar la remisión: " + e.message);
      setImprimiendo(false);
      return;
    }

    // 2. Efectos secundarios (Impresión y Notificación por correo) aislados del guardado
    try {
      await imprimirRemision({
        datos: datosOficiales,
        lineas,
        pesoNetoTotal,
        pesoBrutoTotal,
      });

      const correosDB = await listarCorreos();
      const correosDestino = correosDB.map((c) => c.correo);

      if (correosDestino.length > 0) {
        toast.loading("Generando PDF 1:1 en Cloudinary...", { id: "pdf" });
        const pdfUrl = await generarPDFCloudinary({
          datos: datosOficiales,
          lineas,
          pesoNetoTotal,
          pesoBrutoTotal,
        });

        toast.loading("Enviando correo...", { id: "pdf" });

        const formData = new URLSearchParams();
        formData.append("correos", JSON.stringify(correosDestino));
        formData.append("remisionNo", datosOficiales.remision_no);
        formData.append("datosRemision", JSON.stringify(datosOficiales));
        formData.append("lineas", JSON.stringify(lineas));
        formData.append("pdfUrl", pdfUrl);

        const mailRes = await fetch(APPS_SCRIPT_URL, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: formData.toString(),
        });

        if (!mailRes.ok) {
          throw new Error("El servidor de correo respondió con error");
        }

        toast.dismiss("pdf");
        toast.success("Correo enviado con PDF 1:1");
      }
    } catch (e: any) {
      toast.dismiss("pdf");
      toast.warning(
        `La remisión ${datosOficiales.remision_no} SÍ se guardó en BD, pero falló la impresión/correo: ${e.message}`
      );
    } finally {
      setImprimiendo(false);
    }
  }

  return { imprimiendo, guardarEImprimir };
}