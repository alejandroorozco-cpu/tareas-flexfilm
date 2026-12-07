import { supabase } from "@/lib/supabase";

export interface UsuarioCatalogo {
  id: string;
  nombre: string;
}

export interface CatalogoContextoResponsiva {
  empleados: UsuarioCatalogo[];
  areas: string[];
  lineas: string[];
}

export interface ConsultaCodigoResponsiva {
  codigo: string;
  descripcion: string;
  fuente: "stock_almacen" | "catalogo_hallazgos" | "hallazgos_manuales" | "sin_registro";
}

export interface SugerenciaCodigoResponsiva {
  code: string;
  description: string;
  origen: "stock_almacen" | "catalogo_hallazgos" | "hallazgos_manuales";
}

export interface EvidenciaTelegram {
  codigo: string;
  messageId?: number;
  enviado: boolean;
}

export interface MaterialResponsiva {
  fotoUrl?: string | null;
  cant: number;
  cod: string;
  desc: string;
  obs?: string;
}

export interface RegistroResponsivaDb {
  id: number;
  folio: string;
  empleado_id: string;
  fecha_registro?: string | null;
  empleado_nombre: string;
  area: string;
  linea: string;
  cantidad?: number | null;
  codigo?: string | null;
  descripcion?: string | null;
  observaciones?: string | null;
  firma_url?: string | null;
  foto_url?: string | null;
  formato_firmado_url?: string | null;
  comentarios?: string | null;
  materiales: MaterialResponsiva[];
  firma_base64: string | null;
  telegram_evidencias: EvidenciaTelegram[];
  drive_url: string | null;
  drive_file_id: string | null;
  user_id: string;
  creado_por: string | null;
  creado_en: string;
}

export interface CoResponsableDb {
  id: number;
  folio: string;
  empleado_id: string;
  empleado_nombre: string;
  codigo: string;
  firma_url?: string | null;
  firma_base64?: string | null;
  momento_firma?: string | null;
  fecha_texto?: string | null;
  user_id: string;
  creado_por: string | null;
  creado_en: string;
}

function escaparIlike(valor: string): string {
  return valor.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

function escaparHtml(valor: unknown): string {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function dataUrlABlob(dataUrl: string): Blob {
  const partes = dataUrl.split(",");
  const mimeMatch = partes[0]?.match(/data:([^;]+);base64/i);
  const mime = mimeMatch?.[1] || "image/png";
  const base64 = partes[1] || "";
  const binario = atob(base64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) {
    bytes[i] = binario.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function normalizarClaveEmpleado(raw: unknown): string {
  const s = String(raw ?? "").trim().toUpperCase().replace(/\s+/g, "");
  if (!s) return "";
  if (/^\d+\.0+$/.test(s)) return s.split(".")[0];
  if (/^\d+$/.test(s)) return String(Number.parseInt(s, 10));
  return s;
}

export async function cargarContextoPersonalDesdeVales(): Promise<CatalogoContextoResponsiva> {
  const [resEmp, resVales, resBitacora, resCoResp] = await Promise.all([
    supabase
      .from("vales_manuales_empleados")
      .select("id, nombre")
      .order("nombre", { ascending: true })
      .limit(3000),
    supabase
      .from("vales_manuales_registros")
      .select("numero_empleado, nombre_empleado")
      .order("id", { ascending: false })
      .limit(2000),
    supabase
      .from("vales_manuales_bitacora")
      .select("numero_empleado, nombre_empleado, area, linea")
      .order("id", { ascending: false })
      .limit(2500),
    supabase
      .from("responsiva_coresponsables")
      .select("empleado_id, empleado_nombre")
      .order("id", { ascending: false })
      .limit(2000),
  ]);

  const mapaEmpleados = new Map<string, UsuarioCatalogo>();
  const setAreas = new Set<string>();
  const setLineas = new Set<string>();

  const registrarEmpleado = (idRaw: unknown, nombreRaw: unknown) => {
    const id = normalizarClaveEmpleado(idRaw);
    const nombre = String(nombreRaw || "").trim().toUpperCase();
    if (!id || !nombre) return;
    if (!mapaEmpleados.has(id)) {
      mapaEmpleados.set(id, { id, nombre });
    }
  };

  if (!resEmp.error && Array.isArray(resEmp.data)) {
    for (const row of resEmp.data as Array<Record<string, unknown>>) {
      registrarEmpleado(row?.id, row?.nombre);
    }
  }

  if (!resVales.error && Array.isArray(resVales.data)) {
    for (const row of resVales.data as Array<Record<string, unknown>>) {
      registrarEmpleado(row?.numero_empleado, row?.nombre_empleado);
    }
  }

  if (!resBitacora.error && Array.isArray(resBitacora.data)) {
    for (const row of resBitacora.data as Array<Record<string, unknown>>) {
      const area = String(row?.area || "").trim().toUpperCase();
      const linea = String(row?.linea || "").trim().toUpperCase();
      if (area) setAreas.add(area);
      if (linea) setLineas.add(linea);
      registrarEmpleado(row?.numero_empleado, row?.nombre_empleado);
    }
  }

  if (!resCoResp.error && Array.isArray(resCoResp.data)) {
    for (const row of resCoResp.data as Array<Record<string, unknown>>) {
      registrarEmpleado(row?.empleado_id, row?.empleado_nombre);
    }
  }

  const empleados = Array.from(mapaEmpleados.values()).sort((a, b) =>
    a.nombre.localeCompare(b.nombre, "es-MX")
  );

  return {
    empleados,
    areas: Array.from(setAreas).sort((a, b) => a.localeCompare(b, "es-MX")),
    lineas: Array.from(setLineas).sort((a, b) => a.localeCompare(b, "es-MX")),
  };
}

export async function cargarUsuariosDesdeVales(): Promise<UsuarioCatalogo[]> {
  const ctx = await cargarContextoPersonalDesdeVales();
  return ctx.empleados;
}

export async function consultarCodigoYStock(
  codigoRaw: string
): Promise<ConsultaCodigoResponsiva> {
  const codigo = codigoRaw.trim().toUpperCase();
  if (!codigo) {
    return {
      codigo: "",
      descripcion: "",
      fuente: "sin_registro",
    };
  }

  const [resStock, resCatHallazgos, resHallazgosManuales] = await Promise.all([
    supabase
      .from("stock_almacen")
      .select("code, description")
      .eq("code", codigo)
      .limit(10),
    supabase
      .from("catalogo_hallazgos")
      .select("code, description")
      .eq("code", codigo)
      .limit(5),
    supabase
      .from("hallazgos_manuales")
      .select("codigo, descripcion")
      .eq("codigo", codigo)
      .limit(5),
  ]);

  const descStock =
    !resStock.error && Array.isArray(resStock.data) && resStock.data[0]
      ? String((resStock.data[0] as Record<string, unknown>).description || "")
          .trim()
          .toUpperCase()
      : "";

  if (descStock) {
    return {
      codigo,
      descripcion: descStock,
      fuente: "stock_almacen",
    };
  }

  const descCat =
    !resCatHallazgos.error && Array.isArray(resCatHallazgos.data) && resCatHallazgos.data[0]
      ? String((resCatHallazgos.data[0] as Record<string, unknown>).description || "")
          .trim()
          .toUpperCase()
      : "";

  if (descCat) {
    return {
      codigo,
      descripcion: descCat,
      fuente: "catalogo_hallazgos",
    };
  }

  const descManual =
    !resHallazgosManuales.error &&
    Array.isArray(resHallazgosManuales.data) &&
    resHallazgosManuales.data[0]
      ? String((resHallazgosManuales.data[0] as Record<string, unknown>).descripcion || "")
          .trim()
          .toUpperCase()
      : "";

  if (descManual) {
    return {
      codigo,
      descripcion: descManual,
      fuente: "hallazgos_manuales",
    };
  }

  return {
    codigo,
    descripcion: "",
    fuente: "sin_registro",
  };
}

export async function buscarSugerenciasCodigo(
  terminoRaw: string,
  limite = 15
): Promise<SugerenciaCodigoResponsiva[]> {
  const limpio = terminoRaw.trim().toUpperCase();
  if (limpio.length < 2) return [];
  const patron = `%${escaparIlike(limpio)}%`;

  const [resStock, resCat, resManual] = await Promise.all([
    supabase
      .from("stock_almacen")
      .select("code, description")
      .or(`code.ilike.${patron},description.ilike.${patron}`)
      .limit(limite),
    supabase
      .from("catalogo_hallazgos")
      .select("code, description")
      .or(`code.ilike.${patron},description.ilike.${patron}`)
      .limit(limite),
    supabase
      .from("hallazgos_manuales")
      .select("codigo, descripcion")
      .or(`codigo.ilike.${patron},descripcion.ilike.${patron}`)
      .limit(limite),
  ]);

  const vistos = new Set<string>();
  const salida: SugerenciaCodigoResponsiva[] = [];

  const agregar = (
    codeRaw: unknown,
    descRaw: unknown,
    origen: SugerenciaCodigoResponsiva["origen"]
  ) => {
    const code = String(codeRaw || "").trim().toUpperCase();
    const description = String(descRaw || "").trim().toUpperCase();
    if (!code || vistos.has(code)) return;
    vistos.add(code);
    salida.push({ code, description, origen });
  };

  if (!resStock.error && Array.isArray(resStock.data)) {
    for (const r of resStock.data as Array<Record<string, unknown>>) {
      agregar(r?.code, r?.description, "stock_almacen");
    }
  }
  if (!resCat.error && Array.isArray(resCat.data)) {
    for (const r of resCat.data as Array<Record<string, unknown>>) {
      agregar(r?.code, r?.description, "catalogo_hallazgos");
    }
  }
  if (!resManual.error && Array.isArray(resManual.data)) {
    for (const r of resManual.data as Array<Record<string, unknown>>) {
      agregar(r?.codigo, r?.descripcion, "hallazgos_manuales");
    }
  }

  return salida.slice(0, limite);
}

export async function obtenerSiguienteFolioReal(): Promise<string> {
  const { data, error } = await supabase
    .from("responsiva_registros")
    .select("folio")
    .order("id", { ascending: false })
    .limit(5000);

  let maxNum = 0;
  if (!error && Array.isArray(data)) {
    for (const row of data) {
      const raw = String(row?.folio || "").trim().toUpperCase();
      const match = raw.match(/^CR[-_]?(\d+)$/);
      if (match) {
        const n = Number.parseInt(match[1], 10);
        if (!Number.isNaN(n) && n > maxNum) {
          maxNum = n;
        }
      }
    }
  }
  return `CR${maxNum + 1}`;
}

async function subirFirmaDataUrlAStorage(
  dataUrlOrUrl: string | null | undefined,
  carpeta: string,
  nombreBase: string
): Promise<string | null> {
  const raw = String(dataUrlOrUrl || "").trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  try {
    const blob = raw.startsWith("data:")
      ? dataUrlABlob(raw)
      : await (await fetch(raw)).blob();
    const rutaArchivo = `${carpeta}/${nombreBase}_${Date.now()}.png`;
    const { error } = await supabase.storage
      .from("responsiva-evidencias")
      .upload(rutaArchivo, blob, { contentType: blob.type || "image/png", upsert: false });
    if (error) {
      console.error("ERROR_STORAGE_FIRMA:", {
        message: error.message,
        statusCode: (error as { statusCode?: unknown }).statusCode ?? null,
        error: (error as { error?: unknown }).error ?? null,
        rutaArchivo,
      });
      return null;
    }
    const { data } = supabase.storage
      .from("responsiva-evidencias")
      .getPublicUrl(rutaArchivo);
    return data?.publicUrl || null;
  } catch (err) {
    console.error("EXCEPCION_STORAGE_FIRMA:", err);
    return null;
  }
}

export async function subirFirmaResponsivaStorage(
  firmaDataUrl: string,
  folio: string,
  empleadoId: string
): Promise<string | null> {
  const emp = String(empleadoId || "EMP").trim().toUpperCase();
  return subirFirmaDataUrlAStorage(firmaDataUrl, `${folio}/${emp}`, `firma_resp_${folio}`);
}

export async function subirFirmaCoResponsableStorage(
  firmaDataUrl: string,
  folio: string,
  empleadoId: string,
  codigo: string
): Promise<string | null> {
  const emp = String(empleadoId || "CORESP").trim().toUpperCase();
  const cod = String(codigo || "ITEM").trim().toUpperCase();
  return subirFirmaDataUrlAStorage(firmaDataUrl, `${folio}/${emp}`, `firma_co_${cod}`);
}

export async function enviarFotosTelegram(
  folio: string,
  items: Array<{
    cant: number;
    cod: string;
    desc: string;
    obs?: string;
    fotoBase64?: string | null;
  }>
): Promise<EvidenciaTelegram[]> {
  const token =
    (import.meta.env.VITE_TELEGRAM_BOT_TOKEN as string | undefined) ||
    "8323365682:AAFFwPz7JFF57KC_NGGLruwG8nO9QxDp7dA";
  const chatId =
    (import.meta.env.VITE_TELEGRAM_CHAT_ID as string | undefined) ||
    "-4994463928";

  const resultados: EvidenciaTelegram[] = [];
  for (const item of items) {
    if (!item.fotoBase64) continue;
    if (!token || !chatId) {
      resultados.push({ codigo: item.cod, enviado: false });
      continue;
    }
    try {
      const blob = item.fotoBase64.startsWith("data:")
        ? dataUrlABlob(item.fotoBase64)
        : await (await fetch(item.fotoBase64)).blob();
      const form = new FormData();
      form.append("chat_id", chatId);
      form.append("photo", blob, `${folio}_${item.cod || "item"}.jpg`);
      form.append(
        "caption",
        `Folio: ${folio}\nCódigo: ${item.cod}\nCant: ${item.cant}\nDesc: ${item.desc}`
      );

      const resp = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: "POST",
        body: form,
      });
      const json = await resp.json().catch(() => null);
      resultados.push({
        codigo: item.cod,
        messageId: json?.result?.message_id,
        enviado: Boolean(resp.ok && json?.ok),
      });
    } catch {
      resultados.push({ codigo: item.cod, enviado: false });
    }
  }
  return resultados;
}

export async function subirHojaADrive(
  folio: string,
  htmlFinal: string,
  meta?: {
    empleadoId?: string;
    empleadoNombre?: string;
    codigo?: string;
    fotoBase64?: string | null;
    firmaBase64?: string | null;
    pdfBase64?: string | null;
  }
): Promise<{
  driveUrl: string | null;
  driveFileId: string | null;
  firmaUrl?: string | null;
  firmaDirectUrl?: string | null;
  fotoUrl?: string | null;
  fotoDirectUrl?: string | null;
  pdfUrl?: string | null;
}> {
  const webhookUrl =
    (import.meta.env.VITE_DRIVE_UPLOAD_URL as string | undefined) ||
    "https://script.google.com/macros/s/AKfycbzWv01j3zo4_L7kDG3MgOhuJNZHroVWYWjPrRLeGxoNI9m_R7B10siKxyjyyT-Ll93g/exec";

  const rootFolderId =
    (import.meta.env.VITE_DRIVE_RESPONSIVA_FOLDER_ID as string | undefined) ||
    "1x1CoPB_63IT86xZz8EZdTGNLlrEf2Umn";
  const empId = String(meta?.empleadoId || "").trim().toUpperCase();
  const empNombre = String(meta?.empleadoNombre || "").trim().toUpperCase();
  const subFolderName =
    empId && empNombre
      ? `${empId} - ${empNombre}`
      : empId || empNombre || "SIN_EMPLEADO";
  const codLimpio = String(meta?.codigo || "ITEM").trim().toUpperCase();

  const resp = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      rootFolderId,
      subFolderName,
      folio,
      pdfFileName: `Carta_Responsiva_${folio}.pdf`,
      fotoFileName: `FOTO_${folio}_${codLimpio}.jpg`,
      firmaFileName: `FIRMA_${folio}.png`,
      fileName: `${folio}.html`,
      mimeType: "text/html",
      content: htmlFinal,
      pdfBase64: meta?.pdfBase64 || null,
      fotoBase64: meta?.fotoBase64 || null,
      firmaBase64: meta?.firmaBase64 || null,
    }),
  });

  if (!resp.ok) {
    return { driveUrl: null, driveFileId: null };
  }
  const json = await resp.json().catch(() => null);
  return {
    driveUrl: json?.url || json?.driveUrl || null,
    driveFileId: json?.fileId || json?.driveFileId || null,
    firmaUrl: json?.firmaUrl || null,
    firmaDirectUrl: json?.firmaDirectUrl || null,
    fotoUrl: json?.fotoUrl || null,
    fotoDirectUrl: json?.fotoDirectUrl || null,
    pdfUrl: json?.pdfUrl || null,
  };
}

export async function guardarResponsivaLocal(input: {
  folio: string;
  empleadoId: string;
  fechaRegistro?: string;
  empleadoNombre: string;
  area: string;
  linea: string;
  materiales: MaterialResponsiva[];
  fotoUrl?: string | null;
  observaciones?: string;
  comentarios?: string;
  firmaUrl?: string | null;
  firmaBase64?: string;
  telegramEvidencias: EvidenciaTelegram[];
  driveUrl: string | null;
  driveFileId: string | null;
  userId: string;
  creadoPor: string | null;
}): Promise<RegistroResponsivaDb> {
  const primerItem = input.materiales[0];
  const firmaResuelta =
    input.firmaUrl ||
    (input.firmaBase64 && /^https?:\/\//i.test(input.firmaBase64)
      ? input.firmaBase64
      : null);

  const { data, error } = await supabase
    .from("responsiva_registros")
    .insert([
      {
        folio: input.folio,
        empleado_id: input.empleadoId,
        fecha_registro: input.fechaRegistro || new Date().toLocaleString("es-MX"),
        empleado_nombre: input.empleadoNombre,
        area: input.area,
        linea: input.linea,
        cantidad: primerItem?.cant ?? 1,
        codigo: primerItem?.cod ?? "",
        descripcion: primerItem?.desc ?? "",
        observaciones: input.observaciones ?? primerItem?.obs ?? "",
        comentarios: input.comentarios ?? "",
        firma_url: firmaResuelta,
        foto_url: input.fotoUrl ?? primerItem?.fotoUrl ?? null,
        formato_firmado_url: input.driveUrl,
        materiales: input.materiales,
        firma_base64: "",
        telegram_evidencias: input.telegramEvidencias,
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
  return data as RegistroResponsivaDb;
}

export async function consultarResponsivasPorFolio(
  folio: string
): Promise<RegistroResponsivaDb[]> {
  const limpio = folio.trim().toUpperCase();
  if (!limpio) return [];
  const { data, error } = await supabase
    .from("responsiva_registros")
    .select("*")
    .eq("folio", limpio)
    .order("id", { ascending: true });
  if (error || !Array.isArray(data)) return [];
  return data as RegistroResponsivaDb[];
}

export async function subirFotoEvidenciaStorage(
  fotoDataUrl: string,
  codigo: string
): Promise<string | null> {
  const cod = String(codigo || "ITEM").trim().toUpperCase();
  return subirFirmaDataUrlAStorage(fotoDataUrl, "fotos", `foto_${cod}`);
}

export async function consultarResponsivasGuardadas(
  limite = 500
): Promise<RegistroResponsivaDb[]> {
  const { data, error } = await supabase
    .from("responsiva_registros")
    .select("*")
    .order("id", { ascending: false })
    .limit(limite);

  if (error || !Array.isArray(data)) return [];
  return data as RegistroResponsivaDb[];
}

export async function consultarCoResponsablesGuardados(
  limite = 500
): Promise<CoResponsableDb[]> {
  const { data, error } = await supabase
    .from("responsiva_coresponsables")
    .select("*")
    .order("id", { ascending: false })
    .limit(limite);

  if (error || !Array.isArray(data)) return [];
  return data as CoResponsableDb[];
}

export async function consultarCoResponsablesPorFolio(
  folio: string
): Promise<CoResponsableDb[]> {
  const limpio = folio.trim().toUpperCase();
  if (!limpio) return [];
  const { data, error } = await supabase
    .from("responsiva_coresponsables")
    .select("*")
    .ilike("folio", escaparIlike(limpio))
    .order("id", { ascending: false });

  if (error || !Array.isArray(data)) return [];
  return data as CoResponsableDb[];
}

export async function guardarCoResponsableEnSupabase(input: {
  folio: string;
  empleadoId: string;
  empleadoNombre: string;
  codigo: string;
  firmaBase64?: string | null;
  firmaUrl?: string | null;
  registroId?: number | null;
  momentoFirma?: string;
  fechaTexto?: string;
  userId: string;
  creadoPor: string | null;
}): Promise<CoResponsableDb> {
  const folioLimpio = input.folio.trim().toUpperCase();
  const empLimpio = input.empleadoId.trim().toUpperCase();
  const codLimpio = input.codigo.trim().toUpperCase();

  let firmaResuelta = input.firmaUrl || null;
  if (!firmaResuelta && input.firmaBase64) {
    firmaResuelta = await subirFirmaCoResponsableStorage(
      input.firmaBase64,
      folioLimpio,
      empLimpio,
      codLimpio
    );
  }
  if (!firmaResuelta && input.firmaBase64 && /^https?:\/\//i.test(input.firmaBase64)) {
    firmaResuelta = input.firmaBase64;
  }

  const filaInsert: Record<string, unknown> = {
    folio: folioLimpio,
    empleado_id: empLimpio,
    empleado_nombre: input.empleadoNombre.trim().toUpperCase(),
    codigo: codLimpio,
    firma_url: firmaResuelta,
    momento_firma: input.momentoFirma || "Firma Co-Responsable",
    fecha_texto: input.fechaTexto || new Date().toLocaleString("es-MX"),
    user_id: input.userId,
    creado_por: input.creadoPor,
  };

  let { data, error } = await supabase
    .from("responsiva_coresponsables")
    .insert([filaInsert])
    .select("*")
    .single();

  if (error && /firma_url/i.test(error.message || "")) {
    delete filaInsert.firma_url;
    const reintento = await supabase
      .from("responsiva_coresponsables")
      .insert([filaInsert])
      .select("*")
      .single();
    data = reintento.data;
    error = reintento.error;
  }

  if (error) {
    throw new Error(error.message || "Error al guardar co-responsable");
  }

  const guardado = data as CoResponsableDb;
  if (!guardado.firma_url && firmaResuelta) {
    guardado.firma_url = firmaResuelta;
  }
  if (!guardado.firma_base64 && input.firmaBase64) {
    guardado.firma_base64 = firmaResuelta || input.firmaBase64;
  }
  return guardado;
}

function partirEnLineasImpresion(
  textoRaw: string,
  maxChars: number,
  maxLineas: number
): string[] {
  const limpio = String(textoRaw || "").trim();
  if (!limpio) return Array.from({ length: maxLineas }, () => "");
  const palabras = limpio.split(/\s+/);
  const lineas: string[] = [];
  let actual = "";
  for (const p of palabras) {
    let palabra = p;
    while (palabra.length > maxChars) {
      if (actual) {
        lineas.push(actual);
        actual = "";
      }
      lineas.push(`${palabra.slice(0, maxChars - 1)}-`);
      palabra = palabra.slice(maxChars - 1);
    }
    const candidato = actual ? `${actual} ${palabra}` : palabra;
    if (candidato.length <= maxChars) {
      actual = candidato;
    } else {
      if (actual) lineas.push(actual);
      actual = palabra;
    }
  }
  if (actual) lineas.push(actual);
  if (lineas.length > maxLineas) {
    const cortadas = lineas.slice(0, maxLineas);
    cortadas[maxLineas - 1] = `${cortadas[maxLineas - 1]} ...`.slice(0, maxChars);
    return cortadas;
  }
  while (lineas.length < maxLineas) lineas.push("");
  return lineas;
}

export async function construirHojaDesdePlantilla(datos: {
  folio?: string;
  fechaTexto: string;
  empleadoId: string;
  empleadoNombre: string;
  area: string;
  firmaBase64?: string | null;
  item?: { cant: number; cod: string; desc: string; obs?: string };
  items?: Array<{ cant: number; cod: string; desc: string; obs?: string }>;
}): Promise<string> {
  const resp = await fetch("/templates/Carta_Responsiva.html");
  const htmlRaw = await resp.text();
  if (!resp.ok || !htmlRaw.includes("data-field=")) {
    throw new Error("Plantilla Carta_Responsiva.html no disponible");
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlRaw, "text/html");
  for (const imgEl of Array.from(doc.querySelectorAll("img"))) { const srcActual = (imgEl.getAttribute("src") || "").trim(); if (!srcActual.startsWith("/") || srcActual.startsWith("//")) continue; try { const rImg = await fetch(srcActual); if (!rImg.ok) continue; const bImg = await rImg.blob(); const dImg = await new Promise<string>((resolve) => { const fr = new FileReader(); fr.onload = () => resolve(String(fr.result || "")); fr.onerror = () => resolve(""); fr.readAsDataURL(bImg); }); if (dImg) imgEl.setAttribute("src", dImg); } catch { /* conserva ruta */ } } if (datos.folio) {
    doc.title = `${datos.folio} — Carta Responsiva`;
  }

  const setField = (campo: string, valor: string) => {
    const el = doc.querySelector(`[data-field="${campo}"]`);
    if (el) el.textContent = valor;
  };

  const listaItems =
    Array.isArray(datos.items) && datos.items.length > 0
      ? datos.items
      : datos.item
        ? [datos.item]
        : [];

  const primerItem = listaItems[0] || { cant: 1, cod: "", desc: "", obs: "" };
  const campoCantInicial = doc.querySelector('[data-field="cantidad"]'); const filaBase = campoCantInicial?.closest("tr") || null; const tbody = filaBase?.parentElement || null; if (tbody && filaBase && listaItems.length > 0) { listaItems.forEach((it, indice) => { const fila = indice === 0 ? filaBase : (filaBase.cloneNode(true) as HTMLTableRowElement); const descCols = partirEnLineasImpresion(it.desc || "", 18, 3); const setEnFila = (campo: string, valor: string) => { const el = fila.querySelector(`[data-field="$${campo}"]`); if (el) el.textContent = valor; }; setEnFila("cantidad", String(it.cant ?? "")); setEnFila("codigo", String(it.cod || "").toUpperCase()); setEnFila("descripcion_1", descCols[0]); setEnFila("descripcion_2", descCols[1]); setEnFila("descripcion_3", descCols[2]); setEnFila("observaciones", String(it.obs || "").toUpperCase()); if (indice > 0) { tbody.appendChild(fila); } }); } else { const descLineas = partirEnLineasImpresion(primerItem.desc || "", 18, 3); setField("cantidad", String(primerItem.cant ?? "")); setField("codigo", String(primerItem.cod || "").toUpperCase()); setField("descripcion_1", descLineas[0]); setField("descripcion_2", descLineas[1]); setField("descripcion_3", descLineas[2]); setField("observaciones", String(primerItem.obs || "").toUpperCase()); } const nombreLineas = partirEnLineasImpresion(datos.empleadoNombre, 18, 2);
  setField("fecha", ` ${datos.fechaTexto}`);
  setField("empleado_nombre_1", nombreLineas[0]);
  setField("empleado_nombre_2", nombreLineas[1]);
  setField("empleado_id", String(datos.empleadoId || "").toUpperCase());
  setField("area", String(datos.area || "").toUpperCase());

  const firmaRaw = String(datos.firmaBase64 || "").trim();
  const firmaSrc = /^(https?:\/\/|data:image\/)/i.test(firmaRaw) ? firmaRaw : "";
  const firmaSlot = doc.querySelector('[data-slot="firma"]');
  if (firmaSlot && firmaSrc) {
    firmaSlot.innerHTML = `<div style="width:100%;height:70px;line-height:70px;text-align:center;overflow:hidden;"><img src="${escaparHtml(firmaSrc)}" alt="Firma" style="display:inline-block;vertical-align:middle;max-width:100%;max-height:70px;width:auto;height:auto;object-fit:contain;" /></div>`;
  } else if (!firmaSrc) {
    console.warn("FIRMA_VACIA_EN_PLANTILLA", { folio: datos.folio || "" });
  }

  return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
}

export async function imprimirRegistroResponsiva(
  reg: RegistroResponsivaDb
): Promise<void> {
  const primerMat = Array.isArray(reg.materiales) ? reg.materiales[0] : undefined;
  const cant = reg.cantidad ?? primerMat?.cant ?? 1;
  const cod = reg.codigo || primerMat?.cod || "";
  const desc = reg.descripcion || primerMat?.desc || "";
  const obs = reg.observaciones || primerMat?.obs || "";
  const fechaTexto =
    reg.fecha_registro ||
    (reg.creado_en
      ? new Date(reg.creado_en).toLocaleDateString("es-MX")
      : new Date().toLocaleDateString("es-MX"));

  let firmaSrcImpresion = reg.firma_url || "";
  if (!firmaSrcImpresion && reg.firma_base64 && /^https?:\/\//i.test(reg.firma_base64)) {
    firmaSrcImpresion = reg.firma_base64;
  }

  const materialesImpresion =
    Array.isArray(reg.materiales) && reg.materiales.length > 0
      ? reg.materiales.map((m) => ({
          cant: m.cant ?? 1,
          cod: m.cod || "",
          desc: m.desc || "",
          obs: m.obs || "",
        }))
      : [{ cant, cod, desc, obs }];

  let html = await construirHojaDesdePlantilla({
    folio: reg.folio,
    fechaTexto,
    empleadoId: reg.empleado_id,
    empleadoNombre: reg.empleado_nombre,
    area: reg.area,
    firmaBase64: firmaSrcImpresion || null,
    items: materialesImpresion,
    item: materialesImpresion[0],
  });

  let coRespLista = await consultarCoResponsablesPorFolio(reg.folio);
  if (coRespLista.length === 0) {
    const todas = await consultarCoResponsablesGuardados(500);
    const folioNorm = String(reg.folio || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    coRespLista = todas.filter(
      (c) =>
        String(c.folio || "")
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "") === folioNorm
    );
  }

  let filasCoResp =
    coRespLista.length > 0
      ? coRespLista
      : Array.isArray(reg.materiales)
        ? reg.materiales.flatMap((m) => {
            const extras =
              (
                m as unknown as {
                  responsables?: Array<{ id?: string; nombre?: string; firmaBase64?: string }>;
                }
              ).responsables || [];
            return extras.map((r, idx) => ({
              id: idx + 1,
              folio: reg.folio,
              empleado_id: r.id || "",
              empleado_nombre: r.nombre || "",
              codigo: m.cod || cod,
              user_id: reg.user_id,
              creado_por: reg.creado_por,
              creado_en: reg.creado_en,
              firma_url: r.firmaBase64 && /^https?:\/\//i.test(r.firmaBase64) ? r.firmaBase64 : null,
              firma_base64: r.firmaBase64 || "",
              momento_firma: "FIRMA CO-RESPONSABLE",
            }));
          })
        : [];

  const matsReg = Array.isArray(reg.materiales) ? reg.materiales : []; const leerExtras = (m: unknown) => (m as unknown as { responsables?: Array<{ id?: string; nombre?: string; firmaBase64?: string }> }).responsables || []; const normCo = (v: unknown) => String(v || "").trim().toUpperCase(); const firmaEmbebida = (codigoCo: unknown, idCo: unknown) => { const c = normCo(codigoCo); const e = normCo(idCo); for (const m of matsReg) { for (const r of leerExtras(m)) { if (normCo(r.id) === e && (!c || normCo(m.cod) === c)) { const f = String(r.firmaBase64 || ""); if (f) return f; } } } return ""; }; const descItem = (codigoCo: unknown) => { const c = normCo(codigoCo); const hit = matsReg.find((m) => normCo(m.cod) === c); return String(hit?.desc || desc || "").toUpperCase(); }; const vistosCo = new Set<string>(); const combinadosCo: Array<Record<string, unknown>> = []; for (const co of filasCoResp) { const raw = co as unknown as Record<string, unknown>; const clave = normCo(raw.empleado_id) + "|" + normCo(raw.codigo); if (vistosCo.has(clave)) continue; vistosCo.add(clave); const firmaActual = String(raw.firma_url || raw.firma_base64 || ""); combinadosCo.push(Object.assign({}, raw, { firma_url: firmaActual || firmaEmbebida(raw.codigo, raw.empleado_id), descripcion_item: descItem(raw.codigo) })); } for (const m of matsReg) { for (const r of leerExtras(m)) { const clave = normCo(r.id) + "|" + normCo(m.cod); if (vistosCo.has(clave)) continue; vistosCo.add(clave); combinadosCo.push({ id: clave, folio: reg.folio, empleado_id: String(r.id || ""), empleado_nombre: String(r.nombre || ""), codigo: String(m.cod || ""), firma_url: String(r.firmaBase64 || ""), momento_firma: "FIRMA INICIAL", descripcion_item: String(m.desc || "").toUpperCase() }); } } filasCoResp = combinadosCo as unknown as typeof filasCoResp; if (filasCoResp.length > 0) {
    const origenLogo = typeof window !== "undefined" ? window.location.origin : "";
    const logoAnexoSrc = origenLogo ? `${origenLogo}/vacaciones.jpg` : "/vacaciones.jpg";

    const filasHtml = filasCoResp
      .map((co) => {
        const rawObj = co as unknown as Record<string, unknown>;
        const firmaCoRaw = String(rawObj.firma_url || rawObj.firma_base64 || "").trim();
        const firmaCo = /^(https?:\/\/|data:image\/)/i.test(firmaCoRaw) ? firmaCoRaw : "";
        const herramientaTexto = `${escaparHtml((co.codigo || cod || "").toUpperCase())}<br/>${escaparHtml(String(rawObj.descripcion_item || desc || "").toUpperCase())}`;
        const coRespTexto = `${escaparHtml(
          (co.empleado_nombre || "").toUpperCase()
        )}<br/>(ID: ${escaparHtml((co.empleado_id || "").toUpperCase())})`;
        const firmaHtml = firmaCo
          ? `<img src="${escaparHtml(
              firmaCo
            )}" alt="Firma co-responsable" style="display:block;margin:0 auto;max-height:54px;max-width:130px;object-fit:contain;" />`
          : `<span style="color:#64748b;font-size:11px;">${escaparHtml(
              String(rawObj.momento_firma || "SIN FIRMA").toUpperCase()
            )}</span>`;

        return `
          <tr>
            <td style="border:1.5px solid #1e293b;padding:10px;vertical-align:top;font-size:10px;font-weight:700;width:36%;overflow-wrap:anywhere;word-break:break-word;max-height:60px;">${herramientaTexto}</td>
            <td style="border:1.5px solid #1e293b;padding:10px;vertical-align:top;font-size:10px;font-weight:700;width:36%;overflow-wrap:anywhere;word-break:break-word;">${coRespTexto}</td>
            <td style="border:1.5px solid #1e293b;padding:10px;vertical-align:middle;text-align:center;width:28%;">${firmaHtml}</td>
          </tr>`;
      })
      .join("");

    const anexoHtml = `<style>.anexo-coresponsables tr{page-break-inside:avoid;}.anexo-coresponsables thead{display:table-header-group;}.anexo-coresponsables td{overflow:hidden;}.anexo-coresponsables{page-break-inside:auto;}</style>
      <div class="anexo-coresponsables" style="padding:24px 48px 16px 48px;font-family:Arial,sans-serif;color:#0f172a;background:#fff;box-sizing:border-box;">
        <div style="display:flex;align-items:center;gap:14px;margin-bottom:18px;">
          <img src="${escaparHtml(logoAnexoSrc)}" alt="Logo" style="width:174px;height:48px;object-fit:contain;flex-shrink:0;" />
          <div style="font-size:30px;font-weight:900;letter-spacing:0.5px;line-height:1;">ALMACÉN GENERAL</div>
        </div>
        <div style="text-align:center;font-size:13px;font-weight:800;letter-spacing:0.6px;margin-bottom:14px;">
          ANEXO DE FIRMAS CO-RESPONSABLES
        </div>
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr>
              <th style="border:1.5px solid #1e293b;padding:8px 10px;text-align:left;font-size:12px;font-weight:800;">Herramienta</th>
              <th style="border:1.5px solid #1e293b;padding:8px 10px;text-align:left;font-size:12px;font-weight:800;">Co-Responsable</th>
              <th style="border:1.5px solid #1e293b;padding:8px 10px;text-align:left;font-size:12px;font-weight:800;">Firma</th>
            </tr>
          </thead>
          <tbody>
            ${filasHtml}
          </tbody>
        </table>
      </div>`;

    html = html.replace(/<\/body>/i, `${anexoHtml}\n</body>`);
  }

  const win = window.open("", "_blank", "width=860,height=1040");
  if (!win) {
    window.print();
    return;
  }

  win.document.open();
  win.document.write(html);
  win.document.close();

  const dispararImpresion = () => {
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
    dispararImpresion();
  } else {
    win.addEventListener("load", dispararImpresion, { once: true });
  }
}

export async function crearThumbnailFirma(
  dataUrl: string,
  maxAncho = 180,
  maxAlto = 90
): Promise<string> {
  const raw = String(dataUrl || "").trim();
  if (!raw.startsWith("data:image/")) return raw;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(
        maxAncho / (img.width || maxAncho),
        maxAlto / (img.height || maxAlto),
        1
      );
      const w = Math.max(1, Math.round((img.width || maxAncho) * escala));
      const h = Math.max(1, Math.round((img.height || maxAlto) * escala));

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(raw);
        return;
      }
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/png", 0.8));
    };
    img.onerror = () => resolve(raw);
    img.src = raw;
  });
}