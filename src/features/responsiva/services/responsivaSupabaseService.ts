import { supabase } from "@/lib/supabase";

export interface UsuarioCatalogo {
  id: string;
  nombre: string;
}

export interface EvidenciaTelegram {
  codigo: string;
  messageId?: number;
  enviado: boolean;
}

export interface MaterialResponsiva {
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
  momento_firma?: string | null;
  fecha_texto?: string | null;
  user_id: string;
  creado_por: string | null;
  creado_en: string;
}

export async function cargarUsuariosDesdeVales(): Promise<UsuarioCatalogo[]> {
  const { data, error } = await supabase
    .from("vales_manuales_empleados")
    .select("id, nombre")
    .order("nombre", { ascending: true });

  if (error || !Array.isArray(data)) return [];
  return data
    .filter((u) => u?.id && u?.nombre)
    .map((u) => ({
      id: String(u.id).trim().toUpperCase(),
      nombre: String(u.nombre).trim().toUpperCase(),
    }));
}

export async function obtenerSiguienteFolioReal(): Promise<string> {
  const { data, error } = await supabase
    .from("responsiva_registros")
    .select("folio")
    .order("id", { ascending: false })
    .limit(1000);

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

export async function consultarCoResponsablesGuardados(limite = 500): Promise<CoResponsableDb[]> {
  const { data, error } = await supabase
    .from("responsiva_coresponsables")
    .select("*")
    .order("id", { ascending: false })
    .limit(limite);

  if (error || !Array.isArray(data)) return [];
  return data as CoResponsableDb[];
}

export async function consultarCoResponsablesPorFolio(folio: string): Promise<CoResponsableDb[]> {
  const limpio = folio.trim().toUpperCase();
  if (!limpio) return [];
  const { data, error } = await supabase
    .from("responsiva_coresponsables")
    .select("*")
    .ilike("folio", limpio)
    .order("id", { ascending: false });

  if (error || !Array.isArray(data)) return [];
  return data as CoResponsableDb[];
}

export async function guardarCoResponsableEnSupabase(input: {
  folio: string;
  empleadoId: string;
  empleadoNombre: string;
  codigo: string;
  momentoFirma?: string;
  fechaTexto?: string;
  userId: string;
  creadoPor: string | null;
}): Promise<CoResponsableDb> {
  const { data, error } = await supabase
    .from("responsiva_coresponsables")
    .insert([
      {
        folio: input.folio.trim().toUpperCase(),
        empleado_id: input.empleadoId.trim().toUpperCase(),
        empleado_nombre: input.empleadoNombre.trim().toUpperCase(),
        codigo: input.codigo.trim().toUpperCase(),
        momento_firma: input.momentoFirma || "Firma Co-Responsable",
        fecha_texto: input.fechaTexto || new Date().toLocaleString("es-MX"),
        user_id: input.userId,
        creado_por: input.creadoPor,
      },
    ])
    .select("*")
    .single();

  if (error) throw new Error(error.message || "No se pudo guardar el co-responsable");
  return data as CoResponsableDb;
}

export async function enviarFotosTelegram(
  folio: string,
  items: Array<{ cod: string; desc: string; fotoB64?: string | null }>
): Promise<EvidenciaTelegram[]> {
  const token = import.meta.env.VITE_TELEGRAM_BOT_TOKEN as string | undefined;
  const chatId = import.meta.env.VITE_TELEGRAM_CHAT_ID as string | undefined;
  if (!token || !chatId) return [];

  const evidencias: EvidenciaTelegram[] = [];
  for (const item of items) {
    if (!item.fotoB64) continue;
    const rawB64 = item.fotoB64.includes(",") ? item.fotoB64.split(",")[1] : item.fotoB64;
    const bin = atob(rawB64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: "image/jpeg" });

    const formData = new FormData();
    formData.append("chat_id", chatId);
    formData.append("caption", `Responsiva ${folio} | ${item.cod} - ${item.desc}`);
    formData.append("photo", blob, `${folio}_${item.cod || "foto"}.jpg`);

    const resp = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
      method: "POST",
      body: formData,
    });

    if (resp.ok) {
      const json = await resp.json();
      evidencias.push({
        codigo: item.cod,
        messageId: json?.result?.message_id,
        enviado: true,
      });
    } else {
      evidencias.push({ codigo: item.cod, enviado: false });
    }
  }
  return evidencias;
}

export async function construirHojaDesdePlantilla(datos: {
  folio: string;
  fechaTexto: string;
  empleadoId: string;
  empleadoNombre: string;
  area: string;
  firmaBase64: string;
  item: MaterialResponsiva;
}): Promise<string> {
  const resp = await fetch("/templates/Carta_Responsiva.html");
  const htmlRaw = await resp.text();
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlRaw, "text/html");

  const setField = (campo: string, valor: string) => {
    const el = doc.querySelector(`[data-field="${campo}"]`);
    if (el) el.textContent = valor;
  };

  const palabrasDesc = datos.item.desc.trim().split(/\s+/).filter(Boolean);
  const partesNombre = datos.empleadoNombre.trim().split(/\s+/).filter(Boolean);
  const mitad = Math.ceil(partesNombre.length / 2);

  setField("cantidad", String(datos.item.cant));
  setField("codigo", datos.item.cod);
  setField("descripcion_1", palabrasDesc.slice(0, 4).join(" "));
  setField("descripcion_2", palabrasDesc.slice(4, 8).join(" "));
  setField("descripcion_3", palabrasDesc.slice(8).join(" "));
  setField("observaciones", datos.item.obs || datos.folio);
  setField("fecha", datos.fechaTexto);
  setField("empleado_nombre_1", partesNombre.slice(0, mitad).join(" "));
  setField("empleado_nombre_2", partesNombre.slice(mitad).join(" "));
  setField("empleado_id", datos.empleadoId);
  setField("area", datos.area);

  const firmaSlot = doc.querySelector('[data-slot="firma"]');
  if (firmaSlot && datos.firmaBase64) {
    firmaSlot.innerHTML = `<img src="${datos.firmaBase64}" alt="Firma" style="max-width:100%;max-height:100%;object-fit:contain;" />`;
  }

  return "<!DOCTYPE html>\n" + doc.documentElement.outerHTML;
}

export async function subirHojaADrive(
  folio: string,
  htmlFinal: string
): Promise<{ driveUrl: string | null; driveFileId: string | null }> {
  const webhookUrl = import.meta.env.VITE_DRIVE_UPLOAD_URL as string | undefined;
  if (!webhookUrl) return { driveUrl: null, driveFileId: null };

  const resp = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: `${folio}.html`,
      mimeType: "text/html",
      content: htmlFinal,
    }),
  });
  if (!resp.ok) return { driveUrl: null, driveFileId: null };
  const json = await resp.json();
  return {
    driveUrl: json?.url || json?.driveUrl || null,
    driveFileId: json?.fileId || json?.driveFileId || null,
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
  observaciones?: string;
  comentarios?: string;
  firmaBase64: string;
  telegramEvidencias: EvidenciaTelegram[];
  driveUrl: string | null;
  driveFileId: string | null;
  userId: string;
  creadoPor: string | null;
}): Promise<RegistroResponsivaDb> {
  const primerItem = input.materiales[0];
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
        formato_firmado_url: input.driveUrl,
        materiales: input.materiales,
        firma_base64: input.firmaBase64,
        telegram_evidencias: input.telegramEvidencias,
        drive_url: input.driveUrl,
        drive_file_id: input.driveFileId,
        user_id: input.userId,
        creado_por: input.creadoPor,
      },
    ])
    .select("*")
    .single();

  if (error) throw new Error(error.message || "Error al guardar responsiva en Supabase");
  return data as RegistroResponsivaDb;
}

export async function consultarResponsivasGuardadas(limite = 500): Promise<RegistroResponsivaDb[]> {
  const { data, error } = await supabase
    .from("responsiva_registros")
    .select("*")
    .order("id", { ascending: false })
    .limit(limite);

  if (error || !Array.isArray(data)) return [];
  return data as RegistroResponsivaDb[];
}