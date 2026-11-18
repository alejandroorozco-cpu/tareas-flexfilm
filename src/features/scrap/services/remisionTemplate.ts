// src/features/scrap/services/remisionTemplate.ts
import type { DatosRemision, TicketLinea } from "../types";
import { generarPdfRemisionHtml } from "@/lib/remisionPdf";

export interface ImprimirRemisionParams {
  datos: DatosRemision;
  lineas: TicketLinea[];
  pesoNetoTotal: number;
  pesoBrutoTotal: number;
}

function escapeHtml(str: string | number | undefined | null): string {
  if (str === undefined || str === null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function generarHTML(params: ImprimirRemisionParams, htmlBase: string): string {
  const { datos, lineas, pesoNetoTotal, pesoBrutoTotal } = params;

  const camposSeguro = {
    fecha: datos.fecha,
    remision_no: datos.remision_no,
    consignatario_nombre: datos.consignatario_nombre,
    consignatario_direccion: datos.consignatario_direccion,
    linea_transporte: datos.linea_transporte,
    caja_no: datos.caja_no,
    sello_no: datos.sello_no,
    placas_caja: datos.placas_caja,
    conductor: datos.conductor,
    visto_bueno_carga: datos.conductor,
    observaciones: datos.observaciones,
    peso_neto_total: pesoNetoTotal.toFixed(2),
    peso_bruto_total: pesoBrutoTotal.toFixed(2),
  };

  let html = htmlBase
    .replace(/\{\{FECHA\}\}/g, escapeHtml(datos.fecha))
    .replace(/\{\{FOLIO\}\}/g, escapeHtml(datos.remision_no))
    .replace(/\{\{CONSIGNATARIO\}\}/g, escapeHtml(datos.consignatario_nombre))
    .replace(/\{\{CONSIGNATARIO_DIRECCION\}\}/g, escapeHtml(datos.consignatario_direccion))
    .replace(/\{\{LINEA_TRANSPORTE\}\}/g, escapeHtml(datos.linea_transporte))
    .replace(/\{\{CAJA\}\}/g, escapeHtml(datos.caja_no))
    .replace(/\{\{SELLO\}\}/g, escapeHtml(datos.sello_no))
    .replace(/\{\{PLACAS\}\}/g, escapeHtml(datos.placas_caja))
    .replace(/\{\{CONDUCTOR\}\}/g, escapeHtml(datos.conductor))
    .replace(/\{\{OBSERVACIONES\}\}/g, escapeHtml(datos.observaciones))
    .replace(/\{\{PESO_NETO\}\}/g, pesoNetoTotal.toFixed(2))
    .replace(/\{\{PESO_BRUTO\}\}/g, pesoBrutoTotal.toFixed(2));

  html = html
    .replace(/05\/11\/2026/g, escapeHtml(datos.fecha))
    .replace(/03051126/g, escapeHtml(datos.remision_no))
    .replace(/Residuos Industriales Mexicanos SA de CV/gi, escapeHtml(datos.consignatario_nombre))
    .replace(/Vista Boulevard 220 Col\. Linda Vista Guadalupe, N\.L\. C\.P\. 67130/gi, escapeHtml(datos.consignatario_direccion))
    .replace(/Reciclados del puerto/gi, escapeHtml(datos.linea_transporte))
    .replace(/2WP009A/gi, escapeHtml(datos.placas_caja))
    .replace(/GABRIEL ENRIQUEZ/gi, escapeHtml(datos.conductor))
    .replace(/MARCOS RANGEL/gi, escapeHtml(datos.conductor))
    .replace(/1,680\.00/g, pesoNetoTotal.toFixed(2))
    .replace(/8,040\.00/g, pesoBrutoTotal.toFixed(2));

  const filasHtml = lineas
    .map(
      (t) => `
      <tr>
        <td>${escapeHtml(t.ticket_no || "-")}</td>
        <td>${escapeHtml(t.codigo || "-")}</td>
        <td>${escapeHtml(t.descripcion || "-")}</td>
        <td style="text-align:right;">${escapeHtml(t.cantidad || 0)} ${escapeHtml(t.unidad || "")}</td>
        <td style="text-align:right;">${Number(t.peso_neto || 0).toFixed(2)}</td>
        <td style="text-align:right;">${Number(t.peso_bruto || 0).toFixed(2)}</td>
      </tr>`
    )
    .join("");

  const obsHtml = datos.observaciones?.trim()
    ? `<div style="margin-top:8px; font-size:11px;"><strong>Observaciones:</strong> ${escapeHtml(datos.observaciones)}</div>`
    : "";

  const tablaSanitizada = `
    <table class="scrap-table">
      <thead>
        <tr>
          <th>Ticket</th>
          <th>Código</th>
          <th>Descripción</th>
          <th>Cantidad</th>
          <th>P. Neto (Kg)</th>
          <th>P. Bruto (Kg)</th>
        </tr>
      </thead>
      <tbody>${filasHtml}</tbody>
    </table>
    <div style="margin-top:6px; font-size:11px;">
      <strong>Caja No.:</strong> ${escapeHtml(datos.caja_no || "-")}
      ${datos.sello_no ? ` | <strong>Sello:</strong> ${escapeHtml(datos.sello_no)}` : ""}
    </div>
    ${obsHtml}
  `;

  const scriptInyeccion = `
    <style>
      .no-print, div:has(> button) { display: none !important; }
      body > div:first-child { display: none !important; }

      .box-body { 
        background-color: #ffffff !important;
        height: auto !important; 
        min-height: 100px !important;
        display: block !important;
        padding: 4px !important;
      }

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
      function inyectarDatos() {
        var campos = ${JSON.stringify(camposSeguro)};
        Object.keys(campos).forEach(function(key) {
          var nodos = document.querySelectorAll('[data-field="' + key + '"]');
          nodos.forEach(function(n) { n.textContent = campos[key] || ""; });
        });

        var el = document.querySelector('.box-body');
        if (el) {
          el.innerHTML = ${JSON.stringify(tablaSanitizada)};
        }
      }
      inyectarDatos();
      document.addEventListener('DOMContentLoaded', inyectarDatos);
    <\/script>
  `;

  return html.replace("</body>", scriptInyeccion + "</body>");
}

export async function imprimirRemision(params: ImprimirRemisionParams): Promise<void> {
  const response = await fetch("/remision_template.html");
  if (!response.ok) throw new Error("No se pudo cargar remision_template.html");
  const html = generarHTML(params, await response.text());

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
        if (document.body.contains(iframe)) document.body.removeChild(iframe);
        resolve();
      }, 3000);
    }, 800);
  });
}

export async function generarPDFCloudinary(params: ImprimirRemisionParams): Promise<string> {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;

  if (!cloudName || !uploadPreset) {
    throw new Error("Faltan variables de entorno de Cloudinary en .env");
  }

  const response = await fetch("/remision_template.html");
  if (!response.ok) throw new Error("No se pudo cargar remision_template.html");
  const html = generarHTML(params, await response.text());

  const pdfBlob = await generarPdfRemisionHtml(html);

  const formData = new FormData();
  formData.append("file", pdfBlob, `remision_${params.datos.remision_no}.pdf`);
  formData.append("upload_preset", uploadPreset);

  const uploadRes = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
    method: "POST",
    body: formData,
  });

  if (!uploadRes.ok) throw new Error("Error al subir PDF a Cloudinary");
  const uploadData = await uploadRes.json();
  return uploadData.secure_url;
}