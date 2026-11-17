export interface DatosEtiquetaGIN {
  id: string;
  po: string;
  proveedor: string;
  factura: string;
  fecha: string;
  motivo: string;
  comprador: string;
  items: { ITEM_CODE: string; DESCRIPTION: string; QUANTITY: string | number }[];
}

function escaparHtml(texto: string): string {
  return (texto || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function imprimirEtiquetaProvisionalGIN(d: DatosEtiquetaGIN): void {
  const filasItems = d.items
    .map(
      (it) =>
        `<li><strong>[${escaparHtml(it.ITEM_CODE)}]</strong> ${escaparHtml(it.DESCRIPTION)} <span>(Cant: ${escaparHtml(String(it.QUANTITY))})</span></li>`
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Etiqueta Provisional GIN - ${escaparHtml(d.id)}</title>
  <style>
    @page { size: letter landscape; margin: 10mm; }
    * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
    body { margin: 0; padding: 0; }
    .card {
      border: 2px solid #1e293b;
      background: #f8fafc;
      padding: 20px 28px;
      min-height: 185mm;
    }
    h1 { text-align: center; font-size: 24pt; margin: 0 0 8px; }
    h2 { text-align: center; font-size: 20pt; margin: 0 0 20px; color: #4c1d95; }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px 30px;
      font-size: 14pt;
      margin-bottom: 20px;
    }
    .grid div strong { color: #0f172a; }
    h3 { font-size: 14pt; margin: 0 0 10px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }
    ul { margin: 0; padding-left: 20px; font-size: 11.5pt; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <h1>ETIQUETA PROVISIONAL - PENDIENTE GIN</h1>
    <h2>ID PENDIENTE: ${escaparHtml(d.id)}</h2>
    <div class="grid">
      <div><strong>PO:</strong> ${escaparHtml(d.po || "—")}</div>
      <div><strong>Fecha:</strong> ${escaparHtml(d.fecha)}</div>
      <div><strong>Proveedor:</strong> ${escaparHtml(d.proveedor || "—")}</div>
      <div><strong>Motivo:</strong> ${escaparHtml(d.motivo || "—")}</div>
      <div><strong>Factura:</strong> ${escaparHtml(d.factura || "—")}</div>
      <div><strong>Comprador:</strong> ${escaparHtml(d.comprador || "—")}</div>
    </div>
    <h3>Artículos Pendientes:</h3>
    <ul>${filasItems || "<li>Sin artículos especificados</li>"}</ul>
  </div>
</body>
</html>`;

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    throw new Error("No se pudo inicializar la vista de impresión");
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    }, 2000);
  }, 250);
}