// src/features/scrap/services/remisionTemplate.ts
// Logica de impresion de la remision. Extraida de guardarYImprimir() sin cambios de comportamiento.
// Mantiene la inyeccion de <script> con JSON.stringify(lineas) porque el HTML es pesado.

import type { DatosRemision, TicketLinea } from "../types";

export interface ImprimirRemisionParams {
  datos: DatosRemision;
  lineas: TicketLinea[];
  pesoNetoTotal: number;
  pesoBrutoTotal: number;
}

/**
 * Carga remision_template.html, inyecta los datos con .replace() y
 * agrega un <script> que renderiza los tickets dinamicamente.
 * Luego monta un iframe oculto, imprime y lo elimina.
 *
 * Misma logica que guardarYImprimir() del original (paso 3).
 */
export async function imprimirRemision(
  params: ImprimirRemisionParams
): Promise<void> {
  const { datos, lineas, pesoNetoTotal, pesoBrutoTotal } = params;

  // 1. Cargar template
  const response = await fetch("/remision_template.html");
  if (!response.ok) {
    throw new Error(
      `No se pudo cargar remision_template.html (status ${response.status})`
    );
  }
  let html = await response.text();

  // 2. Reemplazos basicos (mismos que el original)
  html = html.replace(/05\/11\/2026/g, datos.fecha);
  html = html.replace(/03051126/g, datos.remision_no);
  html = html.replace(/2WP009A/gi, datos.placas_caja);
  html = html.replace(/GABRIEL ENRIQUEZ/gi, datos.conductor);

  // 3. Totales
  html = html.replace(/1,680\.00/g, pesoNetoTotal.toFixed(2));
  html = html.replace(/8,040\.00/g, pesoBrutoTotal.toFixed(2));

  // 4. Script de inyeccion de tickets (mismo que el original)
  const scriptInyeccion = `
    <script>
      window.onload = function() {
        var ticketsHtml = '';
        var tickets = ${JSON.stringify(lineas)};
        tickets.forEach(function(t) {
          ticketsHtml += '<div style="border-bottom: 1px solid #ccc; padding: 5px 0; display: flex; justify-content: space-between;">' +
                         '<span><b>Ticket:</b> ' + t.ticket_no + '</span>' +
                         '<span><b>Code:</b> ' + t.codigo + '</span>' +
                         '<span><b>Cant:</b> ' + t.cantidad + ' ' + t.unidad + '</span>' +
                         '<span><b>P. Neto:</b> ' + t.peso_neto + ' Kg</span>' +
                         '<span><b>P. Bruto:</b> ' + t.peso_bruto + ' Kg</span>' +
                         '</div>';
        });

        var el = document.querySelector('.box-body');
        if(el) el.innerHTML = ticketsHtml;
      };
    <\/script>
  `;
  html = html.replace("</body>", scriptInyeccion + "</body>");

  // 5. Montar iframe, imprimir, limpiar
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "none";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    throw new Error("No se pudo crear el iframe");
  }
  doc.open();
  doc.write(html);
  doc.close();

  // Esperar a que corra el script inyectado antes de imprimir
  await new Promise<void>((resolve) => {
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
        resolve();
      }, 3000);
    }, 800);
  });
}
