import { jsPDF } from "jspdf";

export function abrirPdfBase64(b64: string): void {
  const bytes = atob(b64);
  const arr = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
  window.open(URL.createObjectURL(new Blob([arr], { type: "application/pdf" })), "_blank");
}

export interface DatosEtiquetaGIN {
  id: string; po: string; proveedor: string; factura: string; fecha: string;
  motivo: string; comprador: string;
  items: { ITEM_CODE: string; DESCRIPTION: string; QUANTITY: string | number }[];
}

export function generarEtiquetaProvisionalGIN(d: DatosEtiquetaGIN): string {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "letter" });
  doc.setFillColor(245, 245, 245);
  doc.rect(10, 10, 259, 196, "F");
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(28);
  doc.setFont("helvetica", "bold");
  doc.text("ETIQUETA PROVISIONAL - PENDIENTE GIN", 139.5, 30, { align: "center" });
  doc.setFontSize(22);
  doc.text("ID PENDIENTE: " + d.id, 139.5, 45, { align: "center" });
  doc.setFontSize(16);
  doc.setFont("helvetica", "normal");
  doc.text("PO: " + d.po, 20, 65);
  doc.text("Proveedor: " + d.proveedor, 20, 80);
  doc.text("Factura: " + d.factura, 20, 95);
  doc.text("Fecha: " + d.fecha, 150, 65);
  doc.text("Motivo: " + d.motivo, 150, 80);
  doc.text("Comprador: " + d.comprador, 150, 95);
  doc.setFont("helvetica", "bold");
  doc.text("Artículos Pendientes:", 20, 120);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  let y = 130;
  d.items.forEach((it) => {
    if (y > 190) return;
    doc.text("- [" + it.ITEM_CODE + "] " + it.DESCRIPTION + " (Cant: " + it.QUANTITY + ")", 25, y);
    y += 8;
  });
  return doc.output("datauristring").split(",")[1];
}