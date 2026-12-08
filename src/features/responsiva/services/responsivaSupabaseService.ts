import { supabase } from "@/lib/supabase";
import { dataUrlToBlob, normalizeEmpId } from "../utils/respUtils";
import type {
  CoResponsableDb,
  MaterialFormItem,
  RegistroResponsivaDb,
} from "../utils/typesResp";

export const TELEGRAM_CONFIG = {
  token:
    (import.meta.env.VITE_TELEGRAM_BOT_TOKEN as string | undefined) ||
    "8323365682:AAFFwPz7JFF57KC_NGGLruwG8nO9QxDp7dA",
  chatId:
    (import.meta.env.VITE_TELEGRAM_CHAT_ID as string | undefined) ||
    "-4994463928",
};

export const DRIVE_CONFIG = {
  webhookUrl:
    (import.meta.env.VITE_DRIVE_UPLOAD_URL as string | undefined) ||
    "https://script.google.com/macros/s/AKfycbzWv01j3zo4_L7kDG3MgOhuJNZHroVWYWjPrRLeGxoNI9m_R7B10siKxyjyyT-Ll93g/exec",
  folderMainId:
    (import.meta.env.VITE_DRIVE_RESPONSIVA_FOLDER_ID as string | undefined) ||
    "1x1CoPB_63IT86xZz8EZdTGNLlrEf2Umn",
};

export interface CatalogoContexto {
  empleados: Array<{ id: string; nombre: string }>;
  areas: string[];
  lineas: string[];
}

export interface SugerenciaCodigo {
  code: string;
  description: string;
}

function escapeLike(v: string): string {
  return v.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

function escapeHtml(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function splitLines(textRaw: string, maxChars: number, maxLines: number): string[] {
  const clean = String(textRaw || "").trim();
  if (!clean) return Array.from({ length: maxLines }, () => "");
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let curr = "";

  for (const w of words) {
    let word = w;
    while (word.length > maxChars) {
      if (curr) {
        lines.push(curr);
        curr = "";
      }
      lines.push(`${word.slice(0, maxChars - 1)}-`);
      word = word.slice(maxChars - 1);
    }
    const cand = curr ? `${curr} ${word}` : word;
    if (cand.length <= maxChars) {
      curr = cand;
    } else {
      if (curr) lines.push(curr);
      curr = word;
    }
  }
  if (curr) lines.push(curr);

  if (lines.length > maxLines) {
    const sliced = lines.slice(0, maxLines);
    sliced[maxLines - 1] = `${sliced[maxLines - 1]} ...`.slice(0, maxChars);
    return sliced;
  }
  while (lines.length < maxLines) lines.push("");
  return lines;
}

export async function cargarContextoPersonal(): Promise<CatalogoContexto> {
  const [resEmp, resBitacora] = await Promise.all([
    supabase
      .from("vales_manuales_empleados")
      .select("id, nombre")
      .order("nombre", { ascending: true })
      .limit(3000),
    supabase
      .from("vales_manuales_bitacora")
      .select("numero_empleado, nombre_empleado, area, linea")
      .order("id", { ascending: false })
      .limit(2500),
  ]);

  const mapaEmp = new Map<string, { id: string; nombre: string }>();
  const setAreas = new Set<string>();
  const setLineas = new Set<string>();

  const addEmp = (idRaw: unknown, nomRaw: unknown) => {
    const id = normalizeEmpId(String(idRaw || ""));
    const nombre = String(nomRaw || "").trim().toUpperCase();
    if (!id || !nombre) return;
    if (!mapaEmp.has(id)) mapaEmp.set(id, { id, nombre });
  };

  if (!resEmp.error && Array.isArray(resEmp.data)) {
    for (const r of resEmp.data as Array<Record<string, unknown>>) {
      addEmp(r.id, r.nombre);
    }
  }
  if (!resBitacora.error && Array.isArray(resBitacora.data)) {
    for (const r of resBitacora.data as Array<Record<string, unknown>>) {
      const area = String(r.area || "").trim().toUpperCase();
      const linea = String(r.linea || "").trim().toUpperCase();
      if (area) setAreas.add(area);
      if (linea) setLineas.add(linea);
      addEmp(r.numero_empleado, r.nombre_empleado);
    }
  }

  return {
    empleados: Array.from(mapaEmp.values()).sort((a, b) =>
      a.nombre.localeCompare(b.nombre, "es-MX")
    ),
    areas: Array.from(setAreas).sort((a, b) => a.localeCompare(b, "es-MX")),
    lineas: Array.from(setLineas).sort((a, b) => a.localeCompare(b, "es-MX")),
  };
}

export async function buscarCodigos(terminoRaw: string, limite = 12): Promise<SugerenciaCodigo[]> {
  const q = terminoRaw.trim().toUpperCase();
  if (q.length < 2) return [];
  const pat = `%${escapeLike(q)}%`;

  const [resStock, resCat] = await Promise.all([
    supabase
      .from("stock_almacen")
      .select("code, description")
      .or(`code.ilike.${pat},description.ilike.${pat}`)
      .limit(limite),
    supabase
      .from("catalogo_hallazgos")
      .select("code, description")
      .or(`code.ilike.${pat},description.ilike.${pat}`)
      .limit(limite),
  ]);

  const vistos = new Set<string>();
  const out: SugerenciaCodigo[] = [];

  for (const res of [resStock, resCat]) {
    if (!res.error && Array.isArray(res.data)) {
      for (const row of res.data as Array<Record<string, unknown>>) {
        const code = String(row.code || "").trim().toUpperCase();
        const description = String(row.description || "").trim().toUpperCase();
        if (!code || vistos.has(code)) continue;
        vistos.add(code);
        out.push({ code, description });
      }
    }
  }
  return out.slice(0, limite);
}

export async function obtenerSiguienteFolio(): Promise<string> {
  const { data, error } = await supabase
    .from("responsiva_registros")
    .select("folio")
    .order("id", { ascending: false })
    .limit(5000);

  let maxNum = 0;
  if (!error && Array.isArray(data)) {
    for (const row of data as Array<Record<string, unknown>>) {
      const raw = String(row.folio || "").trim().toUpperCase();
      const match = raw.match(/^CR[-_]?(\d+)$/);
      if (match) {
        const n = Number.parseInt(match[1], 10);
        if (!Number.isNaN(n) && n > maxNum) maxNum = n;
      }
    }
  }
  return `CR${maxNum + 1}`;
}

async function resolveLogoDataUri(doc: Document): Promise<void> {
  for (const imgEl of Array.from(doc.querySelectorAll("img"))) {
    const src = (imgEl.getAttribute("src") || "").trim();
    if (!src.startsWith("/") || src.startsWith("//")) continue;
    try {
      const r = await fetch(src);
      if (!r.ok) continue;
      const b = await r.blob();
      const dataUrl = await new Promise<string>((resolve) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result || ""));
        fr.onerror = () => resolve("");
        fr.readAsDataURL(b);
      });
      if (dataUrl) imgEl.setAttribute("src", dataUrl);
    } catch {
      // Mantiene ruta original si falla fetch local
    }
  }
}

export async function construirHtmlResponsiva(params: {
  folio: string;
  fechaTexto: string;
  empleadoId: string;
  empleadoNombre: string;
  area: string;
  firmaBase64: string;
  items: MaterialFormItem[];
  maxItemsPorHoja?: number;
}): Promise<string> {
  const maxPorHoja = params.maxItemsPorHoja ?? 6;
  const resp = await fetch("/templates/Carta_Responsiva.html");
  const rawHtml = await resp.text();
  if (!resp.ok || !rawHtml.includes('data-hoja="principal"')) {
    throw new Error("Plantilla Carta_Responsiva.html no encontrada");
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, "text/html");
  await resolveLogoDataUri(doc);
  doc.title = `${params.folio} — Carta Responsiva`;

  const bodyEl = doc.body;
  const hoja1 = bodyEl.querySelector('[data-hoja="principal"]');
  const encabezadoBase = hoja1?.querySelector('[data-bloque="encabezado"]');
  const pieBase = hoja1?.querySelector('[data-bloque="pie"]');
  const filaItemBase = hoja1?.querySelector('[data-body="items"] tr');

  const tplItems = bodyEl.querySelector("#tpl-cuerpo-items") as HTMLTemplateElement | null;
  const tplCo = bodyEl.querySelector("#tpl-cuerpo-coresponsables") as HTMLTemplateElement | null;
  const tplPieCo = bodyEl.querySelector("#tpl-pie-coresponsables") as HTMLTemplateElement | null;

  const tablaItemsOrig = tplItems?.content.querySelector('[data-tabla="items"]');
  const cuerpoCoOrig = tplCo?.content.querySelector('[data-bloque="cuerpo-coresponsables"]');
  const pieCoOrig = tplPieCo?.content.querySelector('[data-bloque="pie-coresponsables"]');

  if (!encabezadoBase || !pieBase || !filaItemBase || !tablaItemsOrig || !cuerpoCoOrig || !pieCoOrig) {
    throw new Error("Estructura incompleta en Carta_Responsiva.html");
  }

  const nombreCols = splitLines(params.empleadoNombre, 18, 2);
  const aplicarHeaderFooter = (section: Element, incluirFirmaPrincipal: boolean) => {
    const setF = (campo: string, val: string) => {
      const el = section.querySelector(`[data-field="${campo}"]`);
      if (el) el.textContent = val;
    };
    setF("fecha", ` ${params.fechaTexto}`);
    setF("empleado_nombre_1", nombreCols[0]);
    setF("empleado_nombre_2", nombreCols[1]);
    setF("empleado_nombre_completo", params.empleadoNombre.toUpperCase());
    setF("empleado_id", params.empleadoId.toUpperCase());
    setF("area", params.area.toUpperCase());

    const slotFirma = section.querySelector('[data-slot="firma"]');
    if (slotFirma && incluirFirmaPrincipal && params.firmaBase64) {
      slotFirma.innerHTML = `<img src="${escapeHtml(
        params.firmaBase64
      )}" alt="Firma" style="display:block;margin:0 auto;max-width:100%;max-height:70px;object-fit:contain;" />`;
    }
  };

  const listaItems = params.items.length > 0 ? params.items : [];
  const chunks: MaterialFormItem[][] = [];
  for (let i = 0; i < listaItems.length; i += maxPorHoja) {
    chunks.push(listaItems.slice(i, i + maxPorHoja));
  }
  if (chunks.length === 0) chunks.push([]);

  hoja1?.remove();
  tplItems?.remove();
  tplCo?.remove();
  tplPieCo?.remove();

  chunks.forEach((grupo, idxHoja) => {
    const sec = doc.createElement("section");
    sec.className = "hoja-responsiva";
    sec.setAttribute("data-hoja", `items-${idxHoja + 1}`);
    sec.appendChild(encabezadoBase.cloneNode(true));

    const tablaClon = tablaItemsOrig.cloneNode(true) as HTMLElement;
    const tbodyClon = tablaClon.querySelector('[data-body="items"]');
    const filaTpl = tbodyClon?.querySelector("tr");
    filaTpl?.remove();

    for (const it of grupo) {
      const fila = filaItemBase.cloneNode(true) as HTMLTableRowElement;
      const descCols = splitLines(it.desc || "", 18, 3);
      const setCell = (campo: string, val: string) => {
        const el = fila.querySelector(`[data-field="${campo}"]`);
        if (el) el.textContent = val;
      };
      setCell("cantidad", String(it.cant ?? 1));
      setCell("codigo", String(it.cod || "").toUpperCase());
      setCell("descripcion_1", descCols[0]);
      setCell("descripcion_2", descCols[1]);
      setCell("descripcion_3", descCols[2]);
      setCell("observaciones", String(it.obs || "").toUpperCase());
      tbodyClon?.appendChild(fila);
    }

    sec.appendChild(tablaClon);
    sec.appendChild(pieBase.cloneNode(true));
    aplicarHeaderFooter(sec, true);
    bodyEl.appendChild(sec);
  });

  const coRespPlanos: Array<{
    herramienta: string;
    responsable: string;
    firmaBase64: string;
  }> = [];

  for (const it of listaItems) {
    for (const co of it.responsables || []) {
      coRespPlanos.push({
        herramienta: `${String(it.cod || "").toUpperCase()} — ${String(it.desc || "").toUpperCase()}`,
        responsable: `${String(co.nombre || "").toUpperCase()} (ID: ${String(co.id || "").toUpperCase()})`,
        firmaBase64: co.firmaBase64 || "",
      });
    }
  }

  if (coRespPlanos.length > 0) {
    const hojaCo = doc.createElement("section");
    hojaCo.className = "hoja-responsiva";
    hojaCo.setAttribute("data-hoja", "coresponsables");
    hojaCo.appendChild(encabezadoBase.cloneNode(true));

    const cuerpoCoClon = cuerpoCoOrig.cloneNode(true) as HTMLElement;
    const tbodyCo = cuerpoCoClon.querySelector('[data-body="coresponsables"]');
    const filaCoTpl = tbodyCo?.querySelector("tr");
    filaCoTpl?.remove();

    for (const co of coRespPlanos) {
      const filaCo = filaCoTpl?.cloneNode(true) as HTMLTableRowElement;
      const fHerr = filaCo.querySelector('[data-field="co_herramienta"]');
      const fResp = filaCo.querySelector('[data-field="co_responsable"]');
      const sFirm = filaCo.querySelector('[data-slot="co_firma"]');
      if (fHerr) fHerr.textContent = co.herramienta;
      if (fResp) fResp.textContent = co.responsable;
      if (sFirm) {
        sFirm.innerHTML = co.firmaBase64
          ? `<img src="${escapeHtml(
              co.firmaBase64
            )}" alt="Firma co-responsable" style="display:block;margin:0 auto;max-height:54px;max-width:140px;object-fit:contain;" />`
          : `<span style="font-size:11px;color:#64748b;">SIN FIRMA</span>`;
      }
      tbodyCo?.appendChild(filaCo);
    }

    hojaCo.appendChild(cuerpoCoClon);
    hojaCo.appendChild(pieCoOrig.cloneNode(true));
    aplicarHeaderFooter(hojaCo, false);
    bodyEl.appendChild(hojaCo);
  }

  return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
}

function esperarMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function fetchTelegramConReintento(
  url: string,
  init: RequestInit,
  maxReintentos = 3
): Promise<Response> {
  let intento = 0;
  while (true) {
    const resp = await fetch(url, init);
    if (resp.status !== 429 || intento >= maxReintentos) {
      return resp;
    }
    intento += 1;
    let esperaSeg = 3 * intento;
    try {
      const data = (await resp.clone().json()) as { parameters?: { retry_after?: number } };
      if (typeof data?.parameters?.retry_after === "number" && data.parameters.retry_after > 0) {
        esperaSeg = data.parameters.retry_after + 1;
      }
    } catch {
      // Usa espera por defecto
    }
    await esperarMs(esperaSeg * 1000);
  }
}

function dividirTextoEnPartes(textoLargo: string, maxChars = 3400): string[] {
  if (textoLargo.length <= maxChars) return [textoLargo];
  const lineas = textoLargo.split("\n");
  const partes: string[] = [];
  let actual = "";

  for (const linea of lineas) {
    const candidato = actual ? `${actual}\n${linea}` : linea;
    if (candidato.length <= maxChars) {
      actual = candidato;
    } else {
      if (actual) partes.push(actual);
      actual = linea.length <= maxChars ? linea : linea.slice(0, maxChars);
    }
  }
  if (actual) partes.push(actual);
  return partes;
}

export interface ResultadoEnvioTelegram {
  fotosEnviadas: number;
  fotosPendientes: number;
  partesMensajeEnviadas: number;
  documentoEnviado: boolean;
}

export async function enviarEvidenciasTelegram(
  folio: string,
  empleadoNombre: string,
  items: MaterialFormItem[],
  htmlResumen: string
): Promise<ResultadoEnvioTelegram> {
  const resultado: ResultadoEnvioTelegram = {
    fotosEnviadas: 0,
    fotosPendientes: 0,
    partesMensajeEnviadas: 0,
    documentoEnviado: false,
  };

  if (!TELEGRAM_CONFIG.token || !TELEGRAM_CONFIG.chatId) {
    return resultado;
  }

  const ritmoMs = 2600;
  const detalleLineas = items
    .map((it, idx) => {
      const cod = String(it.cod || "").trim().toUpperCase();
      const desc = String(it.desc || "").trim().toUpperCase();
      const cant = Number(it.cant) || 1;
      const obs = String(it.obs || "").trim().toUpperCase();
      const extraObs = obs ? ` (${obs})` : "";
      return `L${idx + 1}/${items.length} | Cant: ${cant} | ${cod} - ${desc}${extraObs}`;
    })
    .join("\n");

  for (const [idx, it] of items.entries()) {
    if (!it.fotoBase64) continue;
    try {
      const blob = it.fotoBase64.startsWith("data:")
        ? dataUrlToBlob(it.fotoBase64, "image/jpeg")
        : await (await fetch(it.fotoBase64)).blob();
      const form = new FormData();
      form.append("chat_id", TELEGRAM_CONFIG.chatId);
      form.append("photo", blob, `${folio}_L${idx + 1}_${it.cod || "item"}.jpg`);
      form.append(
        "caption",
        `EVIDENCIA RESPONSIVA (${folio}) [${idx + 1}/${items.length}]\nResponsable: ${empleadoNombre}\nCant: ${it.cant} | Código: ${String(it.cod || "").toUpperCase()}\nDesc: ${String(it.desc || "").toUpperCase()}`
      );
      const respFoto = await fetchTelegramConReintento(
        `https://api.telegram.org/bot${TELEGRAM_CONFIG.token}/sendPhoto`,
        { method: "POST", body: form }
      );
      if (respFoto.ok) {
        resultado.fotosEnviadas += 1;
      } else {
        resultado.fotosPendientes += 1;
      }
    } catch {
      resultado.fotosPendientes += 1;
    }
    await esperarMs(ritmoMs);
  }

  const encabezado = `CARTA RESPONSIVA ${folio}\nResponsable: ${empleadoNombre}\nTotal de líneas: ${items.length}\n\nDetalle completo (sin omisiones):\n`;
  const partes = dividirTextoEnPartes(`${encabezado}${detalleLineas}`, 3350);

  for (let i = 0; i < partes.length; i += 1) {
    const prefijoParte = partes.length > 1 ? `[Parte ${i + 1}/${partes.length}] ` : "";
    try {
      const respMsg = await fetchTelegramConReintento(
        `https://api.telegram.org/bot${TELEGRAM_CONFIG.token}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: TELEGRAM_CONFIG.chatId,
            text: `${prefijoParte}${partes[i]}`,
          }),
        }
      );
      if (respMsg.ok) {
        resultado.partesMensajeEnviadas += 1;
      }
    } catch {
      // No bloquea guardado en Supabase
    }
    if (i < partes.length - 1) {
      await esperarMs(ritmoMs);
    }
  }

  await esperarMs(ritmoMs);

  try {
    const htmlBlob = new Blob([htmlResumen], { type: "text/html;charset=utf-8" });
    const formDoc = new FormData();
    formDoc.append("chat_id", TELEGRAM_CONFIG.chatId);
    formDoc.append("document", htmlBlob, `Carta_Responsiva_${folio}.html`);
    formDoc.append(
      "caption",
      `Formato Responsiva ${folio} — ${empleadoNombre} (${items.length} líneas)`
    );
    const respDoc = await fetchTelegramConReintento(
      `https://api.telegram.org/bot${TELEGRAM_CONFIG.token}/sendDocument`,
      { method: "POST", body: formDoc }
    );
    resultado.documentoEnviado = respDoc.ok;
  } catch {
    // No bloquea guardado en Supabase
  }

  return resultado;
}

export async function listarTodasResponsivasParaExcel(filtro?: string): Promise<RegistroResponsivaDb[]> {
  const q = String(filtro || "").trim();
  const loteSize = 1000;
  let desde = 0;
  const acumulado: RegistroResponsivaDb[] = [];

  while (true) {
    let query = supabase.from("responsiva_registros").select("*");
    if (q) {
      const pat = `%${escapeLike(q)}%`;
      query = query.or(
        `folio.ilike.${pat},empleado_nombre.ilike.${pat},empleado_id.ilike.${pat},area.ilike.${pat},codigo.ilike.${pat},descripcion.ilike.${pat}`
      );
    }
    const { data, error } = await query
      .order("id", { ascending: false })
      .range(desde, desde + loteSize - 1);

    if (error || !Array.isArray(data) || data.length === 0) break;
    acumulado.push(...(data as RegistroResponsivaDb[]));
    if (data.length < loteSize) break;
    desde += loteSize;
  }

  return acumulado;
}

export async function subirFormatoADrive(params: {
  folio: string;
  empleadoId: string;
  empleadoNombre: string;
  codigo: string;
  htmlContent: string;
  firmaBase64: string;
  fotoBase64?: string | null;
}): Promise<{ driveUrl: string; driveFileId: string }> {
  const empId = params.empleadoId.trim().toUpperCase();
  const empNom = params.empleadoNombre.trim().toUpperCase();
  const subFolderName =
    empId && empNom ? `${empId} - ${empNom}` : empId || empNom || "SIN_EMPLEADO";

  const resp = await fetch(DRIVE_CONFIG.webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      rootFolderId: DRIVE_CONFIG.folderMainId,
      subFolderName,
      folio: params.folio,
      pdfFileName: `Carta_Responsiva_${params.folio}.pdf`,
      fotoFileName: `FOTO_${params.folio}_${params.codigo || "ITEM"}.jpg`,
      firmaFileName: `FIRMA_${params.folio}.png`,
      fileName: `${params.folio}.html`,
      mimeType: "text/html",
      content: params.htmlContent,
      firmaBase64: params.firmaBase64,
      fotoBase64: params.fotoBase64 || null,
    }),
  });

  if (!resp.ok) {
    return { driveUrl: "", driveFileId: "" };
  }
  const json = await resp.json().catch(() => null);
  return {
    driveUrl: String(json?.url || json?.driveUrl || json?.pdfUrl || json?.htmlUrl || ""),
    driveFileId: String(json?.fileId || json?.driveFileId || ""),
  };
}

export async function guardarResponsivaCompleta(input: {
  folio: string;
  empleadoId: string;
  empleadoNombre: string;
  area: string;
  linea: string;
  fechaRegistro: string;
  items: MaterialFormItem[];
  firmaBase64: string;
  driveUrl: string;
  driveFileId: string;
  userId: string;
  creadoPor: string | null;
}): Promise<RegistroResponsivaDb[]> {
  const materialesLimpios: MaterialFormItem[] = input.items.map((it) => ({
    cant: Number(it.cant) || 1,
    cod: String(it.cod || "").trim().toUpperCase(),
    desc: String(it.desc || "").trim().toUpperCase(),
    obs: String(it.obs || "").trim().toUpperCase(),
    fotoNombre: it.fotoNombre || null,
    fotoBase64: null,
    responsables: (it.responsables || []).map((r) => ({
      id: String(r.id || "").trim().toUpperCase(),
      nombre: String(r.nombre || "").trim().toUpperCase(),
      firmaBase64: r.firmaBase64 || "",
    })),
  }));

  const filasAInsertar = materialesLimpios.map((it) => ({
    folio: input.folio,
    empleado_id: input.empleadoId,
    empleado_nombre: input.empleadoNombre,
    area: input.area,
    linea: input.linea,
    fecha_registro: input.fechaRegistro,
    cantidad: it.cant,
    codigo: it.cod,
    descripcion: it.desc,
    observaciones: it.obs,
    materiales: materialesLimpios,
    firma_base64: input.firmaBase64,
    firma_url: "",
    drive_url: input.driveUrl,
    drive_file_id: input.driveFileId,
    user_id: input.userId,
    creado_por: input.creadoPor,
  }));

  const { data, error } = await supabase
    .from("responsiva_registros")
    .insert(filasAInsertar)
    .select("*");

  if (error || !Array.isArray(data) || data.length === 0) {
    throw new Error(error?.message || "Error al guardar responsiva en Supabase");
  }

  const guardados = data as RegistroResponsivaDb[];

  const coVistos = new Set<string>();
  for (const it of input.items) {
    const codItem = String(it.cod || "").trim().toUpperCase();
    const descItem = String(it.desc || "").trim().toUpperCase();
    for (const co of it.responsables || []) {
      const empCo = String(co.id || "").trim().toUpperCase();
      const nomCo = String(co.nombre || "").trim().toUpperCase();
      const claveCo = `${input.folio}::${codItem}::${empCo}::${nomCo}`;
      if (!empCo || !nomCo || coVistos.has(claveCo)) continue;
      coVistos.add(claveCo);
      await supabase.from("responsiva_coresponsables").insert([
        {
          folio: input.folio,
          empleado_id: empCo,
          empleado_nombre: nomCo,
          codigo: codItem,
          descripcion_item: descItem,
          firma_base64: co.firmaBase64 || "",
          firma_url: "",
          momento_firma: "Firma Inicial",
          fecha_texto: input.fechaRegistro,
          user_id: input.userId,
          creado_por: input.creadoPor,
        },
      ]);
    }
  }

  return guardados;
}

export interface PaginaResponsivasResultado {
  filas: RegistroResponsivaDb[];
  total: number;
}

export async function listarResponsivasPaginado(params: {
  page: number;
  pageSize?: number;
  filtro?: string;
}): Promise<PaginaResponsivasResultado> {
  const pageSize = params.pageSize ?? 15;
  const page = Math.max(1, params.page);
  const desde = (page - 1) * pageSize;
  const hasta = desde + pageSize - 1;
  const q = String(params.filtro || "").trim();

  let query = supabase
    .from("responsiva_registros")
    .select("*", { count: "exact" });

  if (q) {
    const pat = `%${escapeLike(q)}%`;
    query = query.or(
      `folio.ilike.${pat},empleado_nombre.ilike.${pat},empleado_id.ilike.${pat},area.ilike.${pat},codigo.ilike.${pat},descripcion.ilike.${pat}`
    );
  }

  const { data, error, count } = await query
    .order("id", { ascending: false })
    .range(desde, hasta);

  if (error || !Array.isArray(data)) {
    return { filas: [], total: 0 };
  }

  return {
    filas: data as RegistroResponsivaDb[],
    total: typeof count === "number" ? count : data.length,
  };
}

export async function listarRegistrosPorFolio(folio: string): Promise<RegistroResponsivaDb[]> {
  const limpio = folio.trim().toUpperCase();
  if (!limpio) return [];
  const { data, error } = await supabase
    .from("responsiva_registros")
    .select("*")
    .ilike("folio", escapeLike(limpio))
    .order("id", { ascending: true });
  if (error || !Array.isArray(data)) return [];
  return data as RegistroResponsivaDb[];
}

export async function listarCoResponsablesPorFolio(folio: string): Promise<CoResponsableDb[]> {
  const limpio = folio.trim().toUpperCase();
  if (!limpio) return [];
  const { data, error } = await supabase
    .from("responsiva_coresponsables")
    .select("*")
    .ilike("folio", escapeLike(limpio))
    .order("id", { ascending: true });
  if (error || !Array.isArray(data)) return [];
  return data as CoResponsableDb[];
}

export async function imprimirRegistroDesdeSupabase(reg: RegistroResponsivaDb): Promise<void> {
  const coRespDb = await listarCoResponsablesPorFolio(reg.folio);
  const matsBase: MaterialFormItem[] =
    Array.isArray(reg.materiales) && reg.materiales.length > 0
      ? reg.materiales.map((m) => ({
          cant: Number(m.cant) || 1,
          cod: String(m.cod || "").toUpperCase(),
          desc: String(m.desc || "").toUpperCase(),
          obs: String(m.obs || "").toUpperCase(),
          responsables: Array.isArray(m.responsables) ? m.responsables : [],
        }))
      : [
          {
            cant: Number(reg.cantidad) || 1,
            cod: String(reg.codigo || "").toUpperCase(),
            desc: String(reg.descripcion || "").toUpperCase(),
            obs: String(reg.observaciones || "").toUpperCase(),
            responsables: [],
          },
        ];

  if (coRespDb.length > 0) {
    for (const co of coRespDb) {
      const codCo = String(co.codigo || "").trim().toUpperCase();
      const target =
        matsBase.find((m) => m.cod === codCo) || matsBase[0];
      if (target) {
        const yaExiste = target.responsables.some(
          (r) => r.id === co.empleado_id && r.nombre === co.empleado_nombre
        );
        if (!yaExiste) {
          target.responsables.push({
            id: co.empleado_id,
            nombre: co.empleado_nombre,
            firmaBase64: co.firma_base64 || co.firma_url || "",
          });
        }
      }
    }
  }


  const vistosBase = new Set<string>();
  const matsBaseUnicos: MaterialFormItem[] = matsBase.filter((m: MaterialFormItem) => {
    const clave = `${Number(m.cant) || 1}::${String(m.cod || "").trim().toUpperCase()}::${String(m.desc || "").trim().toUpperCase()}::${String(m.obs || "").trim().toUpperCase()}`;
    if (vistosBase.has(clave)) return false;
    vistosBase.add(clave);
    return true;
  });

  const html = await construirHtmlResponsiva({
    folio: reg.folio,
    fechaTexto:
      reg.fecha_registro ||
      (reg.creado_en ? new Date(reg.creado_en).toLocaleDateString("es-MX") : ""),
    empleadoId: reg.empleado_id,
    empleadoNombre: reg.empleado_nombre,
    area: reg.area,
    firmaBase64: reg.firma_base64 || reg.firma_url || "",
    items: matsBaseUnicos,
  });

  const win = window.open("", "_blank", "width=880,height=1040");
  if (!win) {
    window.print();
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();

  const lanzarPrint = () => {
    const imgs = Array.from(win.document.images || []);
    if (imgs.length === 0) {
      window.setTimeout(() => {
        win.focus();
        win.print();
      }, 120);
      return;
    }
    void Promise.all(
      imgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete) return resolve();
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
            window.setTimeout(resolve, 2000);
          })
      )
    ).then(() => {
      window.setTimeout(() => {
        win.focus();
        win.print();
      }, 150);
    });
  };

  if (win.document.readyState === "complete") {
    lanzarPrint();
  } else {
    win.addEventListener("load", lanzarPrint, { once: true });
  }
}

export interface AuditoriaResponsivaDb {
  id: number;
  folio: string;
  codigo: string;
  accion: string;
  empleado_id: string;
  empleado_nombre: string;
  detalle: string;
  actor_user_id: string;
  actor_email: string | null;
  creado_en: string;
}

export async function agregarCoResponsableRpc(params: {
  folio: string;
  codigo: string;
  descripcionItem: string;
  empleadoId: string;
  empleadoNombre: string;
  firmaBase64: string;
  momentoFirma?: string;
  fechaTexto?: string;
  actorUserId: string;
  actorEmail: string | null;
}): Promise<void> {
  const { error } = await supabase.rpc("rpc_agregar_coresponsable_responsiva", {
    p_folio: params.folio,
    p_codigo: params.codigo,
    p_descripcion_item: params.descripcionItem,
    p_empleado_id: params.empleadoId,
    p_empleado_nombre: params.empleadoNombre,
    p_firma_base64: params.firmaBase64,
    p_momento_firma: params.momentoFirma || "Firma Posterior",
    p_fecha_texto: params.fechaTexto || new Date().toLocaleString("es-MX"),
    p_actor_user_id: params.actorUserId,
    p_actor_email: params.actorEmail || "",
  });

  if (error) {
    throw new Error(error.message || "No se pudo agregar el co-responsable");
  }
}

export async function eliminarCoResponsableRpc(params: {
  coResponsableId: number;
  motivo?: string;
  actorUserId: string;
  actorEmail: string | null;
}): Promise<void> {
  const { error } = await supabase.rpc("rpc_eliminar_coresponsable_responsiva", {
    p_coresponsable_id: params.coResponsableId,
    p_motivo: params.motivo || "Corrección de número/asignación",
    p_actor_user_id: params.actorUserId,
    p_actor_email: params.actorEmail || "",
  });

  if (error) {
    throw new Error(error.message || "No se pudo eliminar el co-responsable");
  }
}

export async function listarAuditoriaPorFolio(folio: string): Promise<AuditoriaResponsivaDb[]> {
  const limpio = folio.trim().toUpperCase();
  if (!limpio) return [];
  const { data, error } = await supabase
    .from("responsiva_auditoria")
    .select("*")
    .ilike("folio", escapeLike(limpio))
    .order("id", { ascending: false })
    .limit(50);
  if (error || !Array.isArray(data)) return [];
  return data as AuditoriaResponsivaDb[];
}

export async function imprimirCartaCompletaDesdeSupabase(
  regBase: RegistroResponsivaDb,
  todosLosRegistrosFolio: RegistroResponsivaDb[],
  soloEstaLinea = false
): Promise<void> {
  const coRespDb = await listarCoResponsablesPorFolio(regBase.folio);

  const grupoCompleto =
    todosLosRegistrosFolio.length > 0
      ? todosLosRegistrosFolio
      : await listarRegistrosPorFolio(regBase.folio);
  const origen = soloEstaLinea ? [regBase] : grupoCompleto;
  const matsAcumulados: MaterialFormItem[] = [];

  for (const r of origen) {
    if (Array.isArray(r.materiales) && r.materiales.length > 0) {
      for (const m of r.materiales) {
        matsAcumulados.push({
          cant: Number(m.cant) || 1,
          cod: String(m.cod || "").toUpperCase(),
          desc: String(m.desc || "").toUpperCase(),
          obs: String(m.obs || "").toUpperCase(),
          responsables: Array.isArray(m.responsables) ? [...m.responsables] : [],
        });
      }
    } else {
      matsAcumulados.push({
        cant: Number(r.cantidad) || 1,
        cod: String(r.codigo || "").toUpperCase(),
        desc: String(r.descripcion || "").toUpperCase(),
        obs: String(r.observaciones || "").toUpperCase(),
        responsables: [],
      });
    }
  }

  for (const co of coRespDb) {
    const codCo = String(co.codigo || "").trim().toUpperCase();
    const target = matsAcumulados.find((m) => m.cod === codCo) || matsAcumulados[0];
    if (target) {
      const existe = target.responsables.some(
        (itemCo) =>
          String(itemCo.id).toUpperCase() === String(co.empleado_id).toUpperCase() &&
          String(itemCo.nombre).toUpperCase() === String(co.empleado_nombre).toUpperCase()
      );
      if (!existe) {
        target.responsables.push({
          id: co.empleado_id,
          nombre: co.empleado_nombre,
          firmaBase64: co.firma_base64 || co.firma_url || "",
        });
      }
    }
  }


  const vistosItem = new Set<string>();
  const itemsUnicos: MaterialFormItem[] = matsAcumulados.filter((m: MaterialFormItem) => {
    const clave = `${Number(m.cant) || 1}::${String(m.cod || "").trim().toUpperCase()}::${String(m.desc || "").trim().toUpperCase()}::${String(m.obs || "").trim().toUpperCase()}`;
    if (vistosItem.has(clave)) return false;
    vistosItem.add(clave);
    return true;
  });
  const firmaPrincipal =
    grupoCompleto.find((x) => Boolean(x.firma_base64 || x.firma_url))?.firma_base64 ||
    grupoCompleto.find((x) => Boolean(x.firma_base64 || x.firma_url))?.firma_url ||
    regBase.firma_base64 ||
    regBase.firma_url ||
    "";

  const html = await construirHtmlResponsiva({
    folio: regBase.folio,
    fechaTexto:
      regBase.fecha_registro ||
      (regBase.creado_en ? new Date(regBase.creado_en).toLocaleDateString("es-MX") : ""),
    empleadoId: regBase.empleado_id,
    empleadoNombre: regBase.empleado_nombre,
    area: regBase.area,
    firmaBase64: firmaPrincipal,
    items: itemsUnicos,
  });

  const win = window.open("", "_blank", "width=880,height=1040");
  if (!win) {
    window.print();
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();

  const lanzarPrint = () => {
    const imgs = Array.from(win.document.images || []);
    if (imgs.length === 0) {
      window.setTimeout(() => {
        win.focus();
        win.print();
      }, 120);
      return;
    }
    void Promise.all(
      imgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete) return resolve();
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
            window.setTimeout(resolve, 2000);
          })
      )
    ).then(() => {
      window.setTimeout(() => {
        win.focus();
        win.print();
      }, 150);
    });
  };

  if (win.document.readyState === "complete") {
    lanzarPrint();
  } else {
    win.addEventListener("load", lanzarPrint, { once: true });
  }
}