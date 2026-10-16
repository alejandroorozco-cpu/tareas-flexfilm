// ============================================================
// Generador de PDF de Tiempo Extra
// 1 bloque = 1 HTML completo, idéntico al template original
// ============================================================
import type { BloqueTiempoExtra } from "./tiempoExtra";
import { formatearFecha } from "./tiempoExtra";

export interface DatosPdfTiempoExtra {
  nombreCompleto: string;
  noEmpleado: string;
  departamento: string;
  turno: string;
  puesto: string;
  categoria: "Sindicalizado" | "No Sindicalizado";
  bloques: BloqueTiempoExtra[];
}

/**
 * Genera el HTML COMPLETO de UN bloque (idéntico al template original).
 */
export async function generarHtmlUnBloque(
  datos: DatosPdfTiempoExtra,
  indexBloque: number
): Promise<string> {
  const bloque = datos.bloques[indexBloque];
  if (!bloque) throw new Error(`Bloque ${indexBloque} no existe`);

  const res = await fetch("/templates/tiempo-extra.html");
  if (!res.ok) throw new Error(`No se pudo cargar el template: ${res.status}`);

  let html = await res.text();

  html = rep(html, "nombre_completo", datos.nombreCompleto);
  html = rep(html, "no_empleado", datos.noEmpleado);
  html = rep(html, "departamento", datos.departamento);
  html = rep(html, "turno", datos.turno);
  html = rep(html, "puesto", datos.puesto);
  html = rep(html, "cat_sindicalizado", datos.categoria === "Sindicalizado" ? "[X]" : "[ ]");
  html = rep(html, "cat_nosindicalizado", datos.categoria === "No Sindicalizado" ? "[X]" : "[ ]");

  html = rep(html, "fecha_aplicacion", formatearFecha(bloque.fechaAplicacion));
  html = rep(html, "hora_inicio", bloque.horaInicio);
  html = rep(html, "hora_fin", bloque.horaFin);
  html = rep(html, "total_horas", bloque.totalHoras);
  html = rep(html, "td_habil", bloque.tipoDia === "Habil" ? "[X]" : "[ ]");
  html = rep(html, "td_sabado", bloque.tipoDia === "Sabado" ? "[X]" : "[ ]");
  html = rep(html, "td_domingo", bloque.tipoDia === "Domingo" ? "[X]" : "[ ]");
  html = rep(html, "td_festivo", bloque.tipoDia === "Festivo" ? "[X]" : "[ ]");
  html = rep(html, "mot_emergencia", bloque.motivo === "Emergencia" ? "[X]" : "[ ]");
  html = rep(html, "mot_cierre", bloque.motivo === "Cierre" ? "[X]" : "[ ]");
  html = rep(html, "mot_auditoria", bloque.motivo === "Auditoria" ? "[X]" : "[ ]");
  html = rep(html, "descripcion", bloque.descripcion);
  html = rep(html, "plan_no", !bloque.pudoPlanearse ? "[X]" : "[ ]");
  html = rep(html, "plan_si", bloque.pudoPlanearse ? "[X]" : "[ ]");
  html = rep(html, "plan_explicacion", bloque.explicacion || "N/A");

  html = rep(html, "inv_nombre", datos.nombreCompleto);
  html = rep(html, "inv_no", datos.noEmpleado);
  html = rep(html, "inv_area", datos.departamento);
  html = rep(html, "inv_horas", bloque.totalHoras);

  html = html.replace(/\{\{[^}]+\}\}/g, "");

  return html;
}

/**
 * Compatibilidad: devuelve el primer bloque.
 */
export async function generarHtmlTiempoExtra(
  datos: DatosPdfTiempoExtra
): Promise<string> {
  return generarHtmlUnBloque(datos, 0);
}

/**
 * Abre UNA pestaña con TODOS los bloques apilados en iframes.
 * Cada iframe = 1 página. Al imprimir, cada iframe = 1 hoja.
 */
export async function imprimirTodosLosBloques(
  datos: DatosPdfTiempoExtra
): Promise<void> {
  // Generar todos los HTMLs
  const htmls: string[] = [];
  for (let i = 0; i < datos.bloques.length; i++) {
    htmls.push(await generarHtmlUnBloque(datos, i));
  }

  // Convertir cada HTML a Blob URL (evita problemas de escalado de srcdoc)
  const iframesHtml = htmls
    .map((h, i) => {
      const blob = new Blob([h], { type: "text/html" });
      const url = URL.createObjectURL(blob);
      return `
    <iframe
      class="bloque-iframe"
      data-bloque="${i + 1}"
      src="${url}"
      style="width: 816px; height: 1056px; border: 0; display: block; margin: 0 auto 16px; page-break-after: always; break-after: page;"
      frameborder="0"
    ></iframe>
  `;
    })
    .join("");

  const documento = `
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Tiempo Extra — ${datos.nombreCompleto}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { background: #e8e8e8; }
  .bloque-iframe { background: white; }
  @media print {
    html, body { background: white; }
    .bloque-iframe { 
      page-break-after: always; 
      break-after: page;
      width: 100%;
      height: 100vh;
      margin: 0;
      padding: 0;
    }
    .bloque-iframe:last-child {
      page-break-after: auto;
      break-after: auto;
    }
  }
</style>
</head>
<body>
${iframesHtml}
<script>
  window.addEventListener('load', () => {
    setTimeout(() => {
      window.focus();
      window.print();
    }, 2000);
  });
</script>
</body>
</html>
`;

  const blob = new Blob([documento], { type: "text/html" });
  const url = URL.createObjectURL(blob);

  const ventana = window.open(url, "_blank");
  if (!ventana) {
    URL.revokeObjectURL(url);
    throw new Error("Permite las ventanas emergentes para imprimir");
  }

  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ------------------------------------------------------------
function rep(html: string, clave: string, valor: string): string {
  const regex = new RegExp("\\{\\{" + clave + "\\}\\}", "g");
  return html.replace(regex, esc(valor));
}

function esc(t: string): string {
  return (t || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}