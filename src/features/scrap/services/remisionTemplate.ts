// src/features/scrap/services/remisionTemplate.ts
import type { DatosRemision, TicketLinea } from "../types";
import { generarPdfRemisionHtml } from "@/lib/remisionPdf";

export interface ImprimirRemisionParams {
  datos: DatosRemision;
  lineas: TicketLinea[];
  pesoNetoTotal: number;
  pesoBrutoTotal: number;
}

export function generarHTML(params: ImprimirRemisionParams, htmlBase: string): string {
  const { datos, lineas, pesoNetoTotal, pesoBrutoTotal } = params;
  let html = htmlBase;

  html = html.replace(/05\/11\/2026/g, datos.fecha);
  html = html.replace(/03051126/g, datos.remision_no);
  html = html.replace(/2WP009A/gi, datos.placas_caja);
  html = html.replace(/GABRIEL ENRIQUEZ/gi, datos.conductor);
  html = html.replace(/1,680\.00/g, pesoNetoTotal.toFixed(2));
  html = html.replace(/8,040\.00/g, pesoBrutoTotal.toFixed(2));

  const scriptInyeccion = `
    <style>
      /* 1. Ocultar barra de herramientas */
      .no-print, div:has(> button) { display: none !important; }
      body > div:first-child { display: none !important; }

      /* 2. Forzar a la caja a no tener altura fija ni fondo gris */
      .box-body { 
        background-color: #ffffff !important;
        height: auto !important; 
        min-height: 100px !important;
        display: block !important;
        padding: 0 !important;
      }

      /* 3. Tabla limpia para los tickets */
      .scrap-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 11px;
        margin-top: 5px;
      }
      .scrap-table th, .scrap-table td {
        border: 1px solid #000;
        padding: 4px;
        text-align: left;
      }
      .scrap-table th {
        background-color: #f0f0f0;
        font-weight: bold;
        text-align: center;
      }
    </style>
    <script>
      function inyectarTickets() {
        var tickets = ${JSON.stringify(lineas)};
        var html = '<table class="scrap-table">';
        html += '<thead><tr><th>Ticket</th><th>Código</th><th>Descripción</th><th>Cantidad</th><th>P. Neto</th><th>P. Bruto</th></tr></thead>';
        html += '<tbody>';
        
        tickets.forEach(function(t) {
          html += '<tr>';
          html += '<td>' + (t.ticket_no || '-') + '</td>';
          html += '<td>' + (t.codigo || '-') + '</td>';
          html += '<td>' + (t.descripcion || '-') + '</td>';
          html += '<td>' + (t.cantidad || 0) + ' ' + (t.unidad || '') + '</td>';
          html += '<td>' + (t.peso_neto || 0) + '</td>';
          html += '<td>' + (t.peso_bruto || 0) + '</td>';
          html += '</tr>';
        });
        
        html += '</tbody></table>';

        var el = document.querySelector('.box-body');
        if(el) {
          el.innerHTML = html;
        }
      }
      
      inyectarTickets();
      document.addEventListener('DOMContentLoaded', inyectarTickets);
    <\/script>
  `;
  return html.replace("</body>", scriptInyeccion + "</body>");
}

export async function imprimirRemision(params: ImprimirRemisionParams): Promise<void> {
  const response = await fetch("/remision_template.html");
  if (!response.ok) throw new Error("No se pudo cargar remision_template.html");
  const html = generarHTML(params, await response.text());

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed"; iframe.style.width = "0"; iframe.style.height = "0"; iframe.style.border = "none";
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (!doc) { document.body.removeChild(iframe); throw new Error("No se pudo crear el iframe"); }
  doc.open(); doc.write(html); doc.close();

  await new Promise<void>((resolve) => {
    setTimeout(() => {
      iframe.contentWindow?.focus(); iframe.contentWindow?.print();
      setTimeout(() => { if (document.body.contains(iframe)) document.body.removeChild(iframe); resolve(); }, 3000);
    }, 800);
  });
}

export async function generarPDFCloudinary(params: ImprimirRemisionParams): Promise<string> {
  const response = await fetch("/remision_template.html");
  if (!response.ok) throw new Error("No se pudo cargar remision_template.html");
  const html = generarHTML(params, await response.text());

  const pdfBlob = await generarPdfRemisionHtml(html);

  const cloudName = "n6ucwaf4";
  const formData = new FormData();
  formData.append("file", pdfBlob, `remision_${params.datos.remision_no}.pdf`);
  formData.append("upload_preset", "montacargas_unsigned");

  const uploadRes = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
    method: "POST",
    body: formData,
  });

  if (!uploadRes.ok) throw new Error("Error al subir PDF a Cloudinary");
  const uploadData = await uploadRes.json();
  return uploadData.secure_url;
}