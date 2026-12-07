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

export async function enviarEvidenciasTelegram(
  folio: string,
  empleadoNombre: string,
  items: MaterialFormItem[],
  htmlResumen: string
): Promise<void> {
  if (!TELEGRAM_CONFIG.token || !TELEGRAM_CONFIG.chatId) return;

  for (const it of items) {
    if (!it.fotoBase64) continue;
    try {
      const blob = it.fotoBase64.startsWith("data:")
        ? dataUrlToBlob(it.fotoBase64, "image/jpeg")
        : await (await fetch(it.fotoBase64)).blob();
      const form = new FormData();
      form.append("chat_id", TELEGRAM_CONFIG.chatId);
      form.append("photo", blob, `${folio}_${it.cod || "item"}.jpg`);
      form.append(
        "caption",
        `EVIDENCIA RESPONSIVA\nFolio: ${folio}\nEmpleado: ${empleadoNombre}\nCódigo: ${it.cod}\nCant: ${it.cant}`
      );
      await fetch(`https://api.telegram.org/bot${TELEGRAM_CONFIG.token}/sendPhoto`, {
        method: "POST",
        body: form,
      });
    } catch {
      // Continúa con el siguiente envío
    }
  }

  try {
    const htmlBlob = new Blob([htmlResumen], { type: "text/html;charset=utf-8" });
    const formDoc = new FormData();
    formDoc.append("chat_id", TELEGRAM_CONFIG.chatId);
    formDoc.append("document", htmlBlob, `Carta_Responsiva_${folio}.html`);
    formDoc.append("caption", `Formato Responsiva ${folio} — ${empleadoNombre}`);
    await fetch(`https://api.telegram.org/bot${TELEGRAM_CONFIG.token}/sendDocument`, {
      method: "POST",
      body: formDoc,
    });
  } catch {
    // No bloquea guardado en Supabase
  }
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
}): Promise<RegistroResponsivaDb> {
  const primer = input.items[0];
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

  const { data, error } = await supabase
    .from("responsiva_registros")
    .insert([
      {
        folio: input.folio,
        empleado_id: input.empleadoId,
        empleado_nombre: input.empleadoNombre,
        area: input.area,
        linea: input.linea,
        fecha_registro: input.fechaRegistro,
        cantidad: primer?.cant ?? 1,
        codigo: primer?.cod ?? "",
        descripcion: primer?.desc ?? "",
        observaciones: primer?.obs ?? "",
        materiales: materialesLimpios,
        firma_base64: input.firmaBase64,
        firma_url: "",
        drive_url: input.driveUrl,
        drive_file_id: input.driveFileId,
        user_id: input.userId,
        creado_por: input.creadoPor,
      },
    ])
    .select("*")
    .single();

  if (error) {
    throw new Error(error.message || "Error al guardar responsiva en Supabase");
  }

  const guardado = data as RegistroResponsivaDb;

  for (const it of input.items) {
    for (const co of it.responsables || []) {
      await supabase.from("responsiva_coresponsables").insert([
        {
          folio: guardado.folio,
          empleado_id: String(co.id || "").trim().toUpperCase(),
          empleado_nombre: String(co.nombre || "").trim().toUpperCase(),
          codigo: String(it.cod || "").trim().toUpperCase(),
          descripcion_item: String(it.desc || "").trim().toUpperCase(),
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

  return guardado;
}

export async function listarResponsivas(limite = 300): Promise<RegistroResponsivaDb[]> {
  const { data, error } = await supabase
    .from("responsiva_registros")
    .select("*")
    .order("id", { ascending: false })
    .limit(limite);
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

  const html = await construirHtmlResponsiva({
    folio: reg.folio,
    fechaTexto:
      reg.fecha_registro ||
      (reg.creado_en ? new Date(reg.creado_en).toLocaleDateString("es-MX") : ""),
    empleadoId: reg.empleado_id,
    empleadoNombre: reg.empleado_nombre,
    area: reg.area,
    firmaBase64: reg.firma_base64 || reg.firma_url || "",
    items: matsBase,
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