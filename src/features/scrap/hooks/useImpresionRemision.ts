import { useState } from "react";
import { toast } from "sonner";
import type { DatosRemision, TicketLinea } from "../types";
import { guardarRemisionYtickets, listarCorreos } from "../services/scrapService";
import { imprimirRemision, generarPDFCloudinary } from "../services/remisionTemplate";

const APPS_SCRIPT_URL = import.meta.env.VITE_SCRAP_APPS_SCRIPT_URL as string | undefined;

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

    const ticketsVistos = new Set<string>();

    for (const l of lineas) {
      const ticketLimpio = l.ticket_no.trim().toUpperCase();
      if (!l.codigo.trim() || !ticketLimpio) {
        toast.error("Todos los tickets deben tener Código y No. de Ticket");
        return;
      }
      if (ticketsVistos.has(ticketLimpio)) {
        toast.error(`El ticket ${ticketLimpio} está duplicado en esta remisión`);
        return;
      }
      ticketsVistos.add(ticketLimpio);

      const pNeto = Number(l.peso_neto);
      const pBruto = Number(l.peso_bruto);
      const cant = Number(l.cantidad || 0);

      if (Number.isNaN(cant) || cant < 0) {
        toast.error(`La cantidad del ticket ${ticketLimpio} no puede ser negativa`);
        return;
      }
      if (Number.isNaN(pNeto) || pNeto <= 0) {
        toast.error(`El peso neto del ticket ${ticketLimpio} debe ser mayor a 0`);
        return;
      }
      if (Number.isNaN(pBruto) || pBruto < pNeto) {
        toast.error(`El peso bruto no puede ser menor al peso neto en el ticket ${ticketLimpio}`);
        return;
      }
    }

    setImprimiendo(true);
    let datosOficiales: DatosRemision;

    try {
      const remisionGuardada = await guardarRemisionYtickets({
        lineas,
        pesoNetoTotal,
        pesoBrutoTotal,
        cajaNo: datos.caja_no,
        selloNo: datos.sello_no,
        placasCaja: datos.placas_caja,
        placasTracto: datos.placas_tracto,
        conductor: datos.conductor,
        licenciaChofer: datos.licencia_chofer,
        folioCartaPorte: datos.folio_carta_porte,
        manifiestoNo: datos.manifiesto_no,
        observaciones: datos.observaciones,
        creadoPor,
        embarcadorNombre: datos.embarcador_nombre,
        consignatarioNombre: datos.consignatario_nombre,
        consignatarioDireccion: datos.consignatario_direccion,
        lineaTransporte: datos.linea_transporte,
        vistoBuenoSeguridad: datos.visto_bueno_seguridad,
        vistoBuenoCarga: datos.conductor,
      });

      datosOficiales = {
        ...datos,
        remision_no: remisionGuardada.remision_no,
      };

      toast.success(`Remisión ${datosOficiales.remision_no} guardada correctamente`);

      if (onExito) onExito();
    } catch (e: any) {
      toast.error("No se pudo guardar la remisión: " + e.message);
      setImprimiendo(false);
      return;
    }

    try {
      const correosDB = await listarCorreos();
      const correosDestino = correosDB.map((c) => c.correo);

      if (correosDestino.length > 0) {
        if (!APPS_SCRIPT_URL) {
          throw new Error("Falta configurar VITE_SCRAP_APPS_SCRIPT_URL en .env");
        }

        toast.loading("Generando PDF 1:1 en Cloudinary...", { id: "pdf" });
        const pdfUrl = await generarPDFCloudinary({
          datos: datosOficiales,
          lineas,
          pesoNetoTotal,
          pesoBrutoTotal,
        });

        const fotosTickets = lineas
          .filter((l) => Boolean(l.foto_url))
          .map((l) => ({
            ticket_no: l.ticket_no,
            codigo: l.codigo,
            peso_neto: l.peso_neto,
            peso_bruto: l.peso_bruto,
            foto_url: l.foto_url,
          }));

        toast.loading("Enviando correo con PDF y evidencia de tickets...", { id: "pdf" });

        const formData = new URLSearchParams();
        formData.append("tipo", "REMISION");
        formData.append("correos", JSON.stringify(correosDestino));
        formData.append("remisionNo", datosOficiales.remision_no);
        formData.append("datosRemision", JSON.stringify(datosOficiales));
        formData.append("lineas", JSON.stringify(lineas));
        formData.append("fotosTickets", JSON.stringify(fotosTickets));
        formData.append("pdfUrl", pdfUrl);
        if (creadoPor) formData.append("usuario", creadoPor);

        const mailRes = await fetch(APPS_SCRIPT_URL, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: formData.toString(),
        });

        if (!mailRes.ok) {
          throw new Error("El servidor de correo respondió con error");
        }

        toast.dismiss("pdf");
        toast.success(
          fotosTickets.length > 0
            ? `Correo enviado con PDF y ${fotosTickets.length} foto(s) de ticket`
            : "Correo enviado con PDF 1:1"
        );
      }

      await imprimirRemision({
        datos: datosOficiales,
        lineas,
        pesoNetoTotal,
        pesoBrutoTotal,
      });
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