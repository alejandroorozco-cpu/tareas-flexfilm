// ============================================================
// Generador de PDF de Tiempo Extra — Soporta múltiples bloques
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
 * Carga el template HTML y genera UNA pagina por cada bloque.
 * Devuelve un string con TODAS las paginas unidas para imprimir.
 */
export async function generarHtmlTiempoExtra(
  datos: DatosPdfTiempoExtra
): Promise<string> {
  // Cargar template
  const res = await fetch("/templates/tiempo-extra.html");
  const templateOriginal = await res.text();

  // Extraer SOLO el contenido del <div class="page"> del template.
  // El template tiene: <html>...<body>...<div class="page">...</div>...</body></html>
  // Vamos a obtener el head + body para reusar.
  
  const matchHead = templateOriginal.match(/<head>([\s\S]*?)<\/head>/);
  const headContenido = matchHead ? matchHead[1] : "";
  
  const matchPage = templateOriginal.match(/<div class="page"[\s\S]*?<\/div>\s*<\/body>/);
  // Mejor: extraer todo el <div class="page"...>...</div> completo (dificil con regex)
  // Vamos a separar en "inicio" (hasta <div class="page") y "fin" (despues del cierre)
  
  const idxPageStart = templateOriginal.indexOf('<div class="page"');
  const idxBodyEnd = templateOriginal.lastIndexOf('</body>');
  
  if (idxPageStart === -1 || idxBodyEnd === -1) {
    throw new Error("No se encontro <div class=\"page\"> en el template");
  }

  const antesDelPage = templateOriginal.substring(0, idxPageStart);
  const desdeBodyEnd = templateOriginal.substring(idxBodyEnd);
  
  // Extraer el contenido del primer <div class="page">...</div> hasta el cierre de body
  // El page termina justo antes de </body>
  const pageTemplate = templateOriginal.substring(idxPageStart, idxBodyEnd);

  // Ahora generar UNA PAGINA POR BLOQUE
  const paginas = datos.bloques.map((bloque, idx) => {
    return construirPagina(pageTemplate, datos, bloque, idx + 1, datos.bloques.length);
  });

  // Unir todo: antes del page + (page1 + page2 + ...) + cierre del body
  const htmlFinal = antesDelPage + paginas.join("\n") + desdeBodyEnd;
  
  return htmlFinal;
}

/**
 * Construye UNA pagina para UN bloque.
 * El template tiene posiciones absolutas (pdf2htmlEX), asi que cada
 * pagina es independiente con su propio <div class="page">.
 */
function construirPagina(
  pageTemplate: string,
  datos: DatosPdfTiempoExtra,
  bloque: BloqueTiempoExtra,
  numeroBloque: number,
  totalBloques: number
): string {
  let html = pageTemplate;

  // ID unico por pagina para evitar colisiones de CSS
  html = html.replace('id="p0"', `id="p0-bloque-${numeroBloque}"`);

  // ============================================================
  // Reemplazos generales (mismos en cada pagina)
  // ============================================================
  html = html.replace(/\{\{nombre_completo\}\}/g, escaparHtml(datos.nombreCompleto));
  html = html.replace(/\{\{no_empleado\}\}/g, escaparHtml(datos.noEmpleado));
  html = html.replace(/\{\{departamento\}\}/g, escaparHtml(datos.departamento));
  html = html.replace(/\{\{turno\}\}/g, escaparHtml(datos.turno));
  html = html.replace(/\{\{puesto\}\}/g, escaparHtml(datos.puesto));

  // Checkbox de categoria
  html = html.replace(
    /\{\{cat_sindicalizado\}\}/g,
    datos.categoria === "Sindicalizado" ? "[X]" : "[ ]"
  );
  html = html.replace(
    /\{\{cat_nosindicalizado\}\}/g,
    datos.categoria === "No Sindicalizado" ? "[X]" : "[ ]"
  );

  // ============================================================
  // Reemplazos especificos del bloque
  // ============================================================
  html = html.replace(/\{\{fecha_aplicacion\}\}/g, escaparHtml(formatearFecha(bloque.fechaAplicacion)));
  html = html.replace(/\{\{hora_inicio\}\}/g, escaparHtml(bloque.horaInicio));
  html = html.replace(/\{\{hora_fin\}\}/g, escaparHtml(bloque.horaFin));
  html = html.replace(/\{\{total_horas\}\}/g, escaparHtml(bloque.totalHoras));
  html = html.replace(/\{\{descripcion\}\}/g, escaparHtml(bloque.descripcion));

  // Checkbox de tipo de dia
  html = html.replace(/\{\{td_habil\}\}/g, bloque.tipoDia === "Habil" ? "[X]" : "[ ]");
  html = html.replace(/\{\{td_sabado\}\}/g, bloque.tipoDia === "Sabado" ? "[X]" : "[ ]");
  html = html.replace(/\{\{td_domingo\}\}/g, bloque.tipoDia === "Domingo" ? "[X]" : "[ ]");
  html = html.replace(/\{\{td_festivo\}\}/g, bloque.tipoDia === "Festivo" ? "[X]" : "[ ]");

  // Checkbox de motivo
  html = html.replace(/\{\{mot_emergencia\}\}/g, bloque.motivo === "Emergencia" ? "[X]" : "[ ]");
  html = html.replace(/\{\{mot_cierre\}\}/g, bloque.motivo === "Cierre" ? "[X]" : "[ ]");
  html = html.replace(/\{\{mot_auditoria\}\}/g, bloque.motivo === "Auditoria" ? "[X]" : "[ ]");

  // Pudo planearse
  html = html.replace(/\{\{plan_no\}\}/g, !bloque.pudoPlanearse ? "[X]" : "[ ]");
  html = html.replace(/\{\{plan_si\}\}/g, bloque.pudoPlanearse ? "[X]" : "[ ]");
  html = html.replace(/\{\{plan_explicacion\}\}/g, escaparHtml(bloque.explicacion || "N/A"));

  // Personal involucrado (mismo empleado por ahora)
  html = html.replace(/\{\{inv_nombre\}\}/g, escaparHtml(datos.nombreCompleto));
  html = html.replace(/\{\{inv_no\}\}/g, escaparHtml(datos.noEmpleado));
  html = html.replace(/\{\{inv_area\}\}/g, escaparHtml(datos.departamento));
  html = html.replace(/\{\{inv_horas\}\}/g, escaparHtml(bloque.totalHoras));

  // ============================================================
  // Reglas de impresion: cada pagina se separa con page-break
  // ============================================================
  // Agregar un estilo inline de page-break-after si no es la ultima
  if (numeroBloque < totalBloques) {
    // Buscamos el cierre del div.page y le inyectamos el estilo
    html = html.replace(
      /(<\/div>)\s*$/,
      '<style>.page { page-break-after: always; break-after: page; }</style>$1'
    );
  }

  return html;
}

function escaparHtml(texto: string): string {
  return (texto || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
