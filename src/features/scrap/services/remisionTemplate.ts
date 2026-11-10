// src/features/scrap/services/remisionTemplate.ts
import type { DatosRemision, TicketLinea } from "../types";

export interface ImprimirRemisionParams {
  datos: DatosRemision;
  lineas: TicketLinea[];
  pesoNetoTotal: number;
  pesoBrutoTotal: number;
}

export async function imprimirRemision(
  params: ImprimirRemisionParams
): Promise<void> {
  const { datos, lineas, pesoNetoTotal, pesoBrutoTotal } = params;

  const response = await fetch("/remision_template.html");
  if (!response.ok) {
    throw new Error(`No se pudo cargar remision_template.html (status ${response.status})`);
  }
  let html = await response.text();

  // Reemplazos basicos
  html = html.replace(/05\/11\/2026/g, datos.fecha);
  html = html.replace(/03051126/g, datos.remision_no);
  html = html.replace(/2WP009A/gi, datos.placas_caja);
  html = html.replace(/GABRIEL ENRIQUEZ/gi, datos.conductor);
  html = html.replace(/1,680\.00/g, pesoNetoTotal.toFixed(2));
  html = html.replace(/8,040\.00/g, pesoBrutoTotal.toFixed(2));

  // Ajuste del script: ahora en dos lineas (Datos arriba, Descripcion abajo)
  const scriptInyeccion = `
    <style>
      .scrap-ticket-item {
        border-bottom: 1px solid #ccc;
        padding: 4px 0;
        font-size: 10px;
      }
      .scrap-ticket-row1 {
        display: flex;
        justify-content: space-between;
        white-space: nowrap;
        overflow: hidden;
      }
      .scrap-ticket-row2 {
        font-style: italic;
        color: #555;
        font-size: 9px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        margin-top: 2px;
      }
    </style>
    <script>
      window.onload = function() {
        var ticketsHtml = '';
        var tickets = ${JSON.stringify(lineas)};
        tickets.forEach(function(t) {
          var tNo = t.ticket_no.substring(0, 10);
          var cod = t.codigo.substring(0, 15);
          
          ticketsHtml += '<div class="scrap-ticket-item">' +
                         '<div class="scrap-ticket-row1">' +
                         '<span><b>Ticket:</b> ' + tNo + '</span>' +
                         '<span><b>Code:</b> ' + cod + '</span>' +
                         '<span><b>Cant:</b> ' + t.cantidad + ' ' + t.unidad + '</span>' +
                         '<span><b>P. Neto:</b> ' + t.peso_neto + '</span>' +
                         '<span><b>P. Bruto:</b> ' + t.peso_bruto + '</span>' +
                         '</div>' +
                         '<div class="scrap-ticket-row2">' +
                         '<b>Desc:</b> ' + t.descripcion +
                         '</div>' +
                         '</div>';
        });

        var el = document.querySelector('.box-body');
        if(el) el.innerHTML = ticketsHtml;
      };
    <\/script>
  `;
  html = html.replace("</body>", scriptInyeccion + "</body>");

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
