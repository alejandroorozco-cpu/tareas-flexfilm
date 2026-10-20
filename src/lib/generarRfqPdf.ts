// ============================================================
// Generador de PDF de RFQ (Request for Quote)
// ============================================================
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

export interface RfqData {
  rfqNo: string;
  fecha: string;
  correoComprador: string;
  nombreSolicitante: string;
  proveedorNombre: string;
  proveedorContacto?: string;
  proveedorDireccion?: string;
  lineas: Array<{
    itemCode: string;
    descripcion: string;
    req_no?: string;
    cantidad: number;
    unidad: string;
  }>;
}

/**
 * Genera el HTML final del RFQ con datos inyectados.
 * @param offsetItem Número inicial para numerar items (default 1)
 */
export async function generarHtmlRfq(
  data: RfqData,
  offsetItem: number = 1
): Promise<string> {
  const res = await fetch("/templates/rfq.html");
  if (!res.ok) {
    throw new Error(`No se pudo cargar el template: ${res.status}`);
  }
  let html = await res.text();

  // Generar filas con offset correcto
  const filasEn = data.lineas
    .map(
      (linea, idx) => `
      <tr>
        <td class="c">${offsetItem + idx}</td>
        <td class="c" style="font-weight: bold;">${escapar(linea.req_no || "")}</td>
        <td>${escapar(linea.itemCode)}</td>
        <td>${escapar(linea.descripcion)}</td>
        <td class="c">${linea.cantidad}</td>
        <td class="c">${escapar(linea.unidad)}</td>
      </tr>
    `
    )
    .join("");

  const filasEs = filasEn;

  html = html.replace(/{{proveedorNombre}}/g, escapar(data.proveedorNombre || ""));
  html = html.replace(/{{proveedorContacto}}/g, escapar(data.proveedorContacto || "—"));
  html = html.replace(/{{proveedorDireccion}}/g, escapar(data.proveedorDireccion || "—"));
  const prsUnicas = Array.from(new Set(data.lineas.map(l => l.req_no).filter(Boolean))).join(", ");
  html = html.replace(/{{rfqNo}}/g, escapar(prsUnicas));
  html = html.replace(/{{rfqFecha}}/g, escapar(data.fecha));
  html = html.replace(/{{correoComprador}}/g, escapar(data.correoComprador));
  html = html.replace(/{{solicitante}}/g, escapar(data.nombreSolicitante));

  let reemplazosHechos = 0;
  html = html.replace(/\{\{filasItems\}\}/g, () => {
    reemplazosHechos++;
    return reemplazosHechos === 1 ? filasEn : filasEs;
  });

  return html;
}

/**
 * Genera un PDF a partir del HTML del RFQ.
 */
export async function generarPdfRfq(data: RfqData, prsTexto?: string): Promise<Blob> {
  const ITEMS_POR_PAGINA = 18;

  // Dividir items en chunks
  const chunks: typeof data.lineas[] = [];
  for (let i = 0; i < data.lineas.length; i += ITEMS_POR_PAGINA) {
    chunks.push(data.lineas.slice(i, i + ITEMS_POR_PAGINA));
  }

  // Función: renderizar HTML de una página
  async function renderizarPagina(
    lineas: typeof data.lineas,
    offsetItem: number,
    esEspanol: boolean,
    incluirCondiciones: boolean
  ): Promise<HTMLCanvasElement> {
    const dataChunk: RfqData = {
      ...data,
      lineas,
    };
    const html = await generarHtmlRfq(dataChunk, offsetItem);

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.left = "-9999px";
    iframe.style.top = "0";
    iframe.style.width = "1000px";
    iframe.style.height = "1400px";
    iframe.style.border = "none";
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument!;
    doc.open();
    doc.write(html);
    doc.close();

    await new Promise((resolve) => {
      if (doc.readyState === "complete") resolve(null);
      else iframe.onload = () => resolve(null);
    });

    // CSS correctivo
    const style = doc.createElement("style");
    style.textContent = `
      /* Ocultar el bloque no deseado */
      ${esEspanol ? ".side:not(.es) { display: none !important; }" : ".side.es { display: none !important; }"}
      ${esEspanol ? 'table.lines:nth-of-type(1) { display: none !important; }' : 'table.lines:nth-of-type(2) { display: none !important; }'}
      ${esEspanol ? '.notes > div:not([lang="es"]) { display: none !important; }' : '.notes > div[lang="es"] { display: none !important; }'}

      ${incluirCondiciones ? "" : ".notes { display: none !important; }"}

      /* HEADER: dejar 2 columnas (proveedor + rfq data) */
      .head {
        display: grid !important;
        grid-template-columns: 1fr 1fr !important;
        gap: 12px 20px !important;
        width: 100% !important;
      }

      /* .side también 2 columnas internas */
      .side {
        display: grid !important;
        grid-template-columns: 1fr 1fr !important;
        gap: 10px 16px !important;
        width: 100% !important;
      }

      /* Items: 1 tabla al 100% */
      .items {
        display: grid !important;
        grid-template-columns: 1fr !important;
        gap: 12px !important;
      }

      /* Notes: 1 columna al 100% */
      .notes {
        display: grid !important;
        grid-template-columns: 1fr !important;
        gap: 12px !important;
      }

      /* Fix: altura de inputs */
      .fill { padding-bottom: 4px !important; line-height: 1.4 !important; min-height: 20px !important; display: block !important; }
      .lbl { line-height: 1.3 !important; margin-bottom: 2px !important; }
      td { padding: 4px 6px !important; line-height: 1.4 !important; }

      body {
        margin: 0 !important;
        padding: 15px !important;
        background: #ffffff !important;
        font-size: 12px !important;
      }
      table { width: 100% !important; table-layout: auto !important; }

      /* Reducir letra de condiciones en español */
      .notes > div[lang="es"] {
        font-size: 10.5px !important;
        line-height: 1.25 !important;
      }
      .notes > div[lang="es"] h3 {
        font-size: 12px !important;
      }
      .notes > div[lang="es"] p {
        margin: 4px 0 !important;
      }

      /* Reducir espacio de items en español */
      .items table.lines:last-of-type td {
        padding: 3px 5px !important;
        font-size: 11.5px !important;
      }
    `;
    doc.head.appendChild(style);

    await new Promise((r) => setTimeout(r, 800));

    const body = doc.body;
    const canvas = await html2canvas(body, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
      windowWidth: body.scrollWidth,
      windowHeight: body.scrollHeight,
      width: body.scrollWidth,
      height: body.scrollHeight,
    });

    document.body.removeChild(iframe);
    return canvas;
  }

  // Generar PDF
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pdfHeight = pdf.internal.pageSize.getHeight();
  let primeraPagina = true;

  // Páginas EN
  for (let i = 0; i < chunks.length; i++) {
    const esUltimoChunk = i === chunks.length - 1;
    const offsetItem = i * ITEMS_POR_PAGINA + 1;
    const canvas = await renderizarPagina(chunks[i], offsetItem, false, esUltimoChunk);

    if (!primeraPagina) pdf.addPage();
    primeraPagina = false;

    const imgData = canvas.toDataURL("image/jpeg", 0.92);
    const imgWidth = pdfWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    
    // Si la imagen cabe en la hoja → agregar directo
    if (imgHeight <= pdfHeight) {
      pdf.addImage(imgData, "JPEG", 0, 0, imgWidth, imgHeight);
    } else {
      // Si excede → paginar
      let heightLeft = imgHeight;
      let position = 0;
      
      pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight);
      heightLeft -= pdfHeight;
      
      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight);
        heightLeft -= pdfHeight;
      }
    }
  }

  // Páginas ES
  for (let i = 0; i < chunks.length; i++) {
    const esUltimoChunk = i === chunks.length - 1;
    const offsetItem = i * ITEMS_POR_PAGINA + 1;
    const canvas = await renderizarPagina(chunks[i], offsetItem, true, esUltimoChunk);

    pdf.addPage();

    const imgData = canvas.toDataURL("image/jpeg", 0.92);
    const imgWidth = pdfWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    // Detectar si excede la hoja
    if (imgHeight > pdfHeight) {
      // Paginar como hicimos antes
      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight);
      heightLeft -= pdfHeight;

      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight);
        heightLeft -= pdfHeight;
      }
    } else {
      pdf.addImage(imgData, "JPEG", 0, 0, imgWidth, imgHeight);
    }
  }

  return pdf.output("blob");
}

// ------------------------------------------------------------
function escapar(texto: string): string {
  return (texto || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}