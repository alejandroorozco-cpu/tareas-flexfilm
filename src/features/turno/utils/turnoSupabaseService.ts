import { onAuthStateChanged } from "firebase/auth";
import { collection, getDocs } from "firebase/firestore";
import { auth, db } from "../../../lib/firebase";
import { supabase } from "../../../lib/supabase";
import { useAuthStore } from "../../../store/authStore";
import { apiTurno } from "./turnoApi";

export type TipoTurno = "matutino" | "vespertino" | "nocturno";

export interface CambioTurnoRegistro {
  id: string;
  idempotency_key: string;
  turno: TipoTurno;
  responsable_saliente: string;
  responsable_entrante: string;
  gins_realizados: number;
  gins_pendientes: string;
  incidencias: string;
  tareas_pendientes: string;
  comentarios: string;
  foto_rampa_url: string | null;
  foto_inspect_url: string | null;
  foto_paqueteria_url: string | null;
  usuario_registro_uid: string | null;
  usuario_registro_email: string | null;
  sincronizado_gas: boolean;
  gas_respuesta: string | null;
  eliminado: boolean;
  created_at: string;
  updated_at: string;
}

export interface NuevoCambioTurnoInput {
  idempotencyKey: string;
  turno: TipoTurno;
  responsableSaliente: string;
  responsableEntrante: string;
  ginsRealizados: number;
  ginsPendientes: string;
  incidencias: string;
  tareasPendientes: string;
  comentarios: string;
  fotoRampaB64: string | null;
  fotoInspectB64: string | null;
  fotoPaqueteriaB64: string | null;
}

function limpiarNombre(raw?: string | null): string {
  if (!raw) return "";
  return raw.toString().trim().toUpperCase();
}

export function obtenerUsuarioSesionTurno(): {
  nombre: string;
  uid: string | null;
  email: string | null;
} {
  const storeUser = useAuthStore.getState().usuario as any;
  const fbUser = auth.currentUser;

  const nombreStore =
    storeUser?.nombre ||
    storeUser?.fullName ||
    storeUser?.displayName ||
    storeUser?.name ||
    (storeUser?.email ? storeUser.email.split("@")[0].replace(/[._-]+/g, " ") : "");

  const nombreFb =
    fbUser?.displayName ||
    (fbUser?.email ? fbUser.email.split("@")[0].replace(/[._-]+/g, " ") : "");

  return {
    nombre: limpiarNombre(nombreStore || nombreFb),
    uid: storeUser?.uid || fbUser?.uid || null,
    email: storeUser?.email || fbUser?.email || null,
  };
}

export function suscribirUsuarioTurno(cb: (nombre: string) => void): () => void {
  const inicial = obtenerUsuarioSesionTurno().nombre;
  if (inicial) cb(inicial);

  const unsubStore = useAuthStore.subscribe(() => {
    const n = obtenerUsuarioSesionTurno().nombre;
    if (n) cb(n);
  });

  const unsubAuth = onAuthStateChanged(auth, () => {
    const n = obtenerUsuarioSesionTurno().nombre;
    if (n) cb(n);
  });

  return () => {
    unsubStore();
    unsubAuth();
  };
}

// Compresión segura en memoria al seleccionar/capturar la imagen (máx 1024px, ~90KB)
export function comprimirImagenArchivo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer el archivo de imagen"));
    reader.onload = (ev) => {
      const src = ev.target?.result as string;
      if (!src) {
        reject(new Error("Imagen vacía"));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error("Formato de imagen inválido"));
      img.onload = () => {
        try {
          const MAX_SIDE = 1024;
          let w = img.width;
          let h = img.height;
          if (w > MAX_SIDE || h > MAX_SIDE) {
            if (w >= h) {
              h = Math.round((h * MAX_SIDE) / w);
              w = MAX_SIDE;
            } else {
              w = Math.round((w * MAX_SIDE) / h);
              h = MAX_SIDE;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("Memoria insuficiente para procesar la foto"));
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", 0.65));
        } catch (e) {
          reject(e);
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

function base64ToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(",");
  const mimeMatch = parts[0]?.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
  const bstr = atob(parts[1] || "");
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new Blob([u8arr], { type: mime });
}

async function subirFotoStorage(
  b64: string | null,
  carpeta: string,
  etiqueta: string
): Promise<{ url: string | null; path: string | null }> {
  if (!b64) return { url: null, path: null };
  const blob = base64ToBlob(b64);
  const path = `${carpeta}/${etiqueta}_${Date.now()}.jpg`;

  const { error } = await supabase.storage
    .from("turno-evidencias")
    .upload(path, blob, { contentType: "image/jpeg", upsert: false });

  if (error) {
    throw new Error(`Error subiendo foto ${etiqueta}: ${error.message}`);
  }

  const { data } = supabase.storage.from("turno-evidencias").getPublicUrl(path);
  return { url: data.publicUrl, path };
}

// READ: Obtener responsables desde Supabase (y sembrar desde GAS la primera vez si está vacío)
export async function listarUsuariosActivosTurno(): Promise<string[]> {
  const snapUsers = await getDocs(collection(db, "users"));
  const nombres = snapUsers.docs
    .map((docSnap) => {
      const data = docSnap.data() as {
        nombre?: string;
        displayName?: string;
        email?: string;
        activo?: boolean;
        estatus?: string;
      };
      if (data.activo === false) return "";
      const estatusNorm = (data.estatus || "activo").toString().trim().toLowerCase();
      if (estatusNorm === "inactivo" || estatusNorm === "baja" || estatusNorm === "suspendido") {
        return "";
      }
      const baseNombre =
        data.nombre ||
        data.displayName ||
        (data.email ? data.email.split("@")[0].replace(/[._-]+/g, " ") : "");
      return limpiarNombre(baseNombre);
    })
    .filter(Boolean);

  return Array.from(new Set(nombres)).sort((a, b) => a.localeCompare(b, "es"));
}

export interface SugerenciaEntranteTurno {
  nombreSugerido: string;
  candidatoRol: string;
  enVacaciones: boolean;
  cubrePorVacaciones: string;
  detalle: string;
}

function normalizarClave(txt?: string | null): string {
  return (txt || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase();
}

function fechaHoyIsoLocal(): string {
  const hoy = new Date();
  const y = hoy.getFullYear();
  const m = String(hoy.getMonth() + 1).padStart(2, "0");
  const d = String(hoy.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function coincideTurnoConRol(valorRol?: string | null, turnoFormulario?: TipoTurno | ""): boolean {
  if (!turnoFormulario) return false;
  const r = normalizarClave(valorRol);
  if (!r) return false;

  if (turnoFormulario === "matutino") {
    return r === "A" || r === "MATUTINO" || r.includes("MAT");
  }
  if (turnoFormulario === "vespertino") {
    return r === "B" || r === "VESPERTINO" || r.includes("VESP");
  }
  return r === "C" || r === "NOCTURNO" || r.includes("NOCT");
}

function extraerCoberturaDesdeUsuarios(
  comentarioCubre: string,
  usuariosActivos: string[]
): string {
  const limp = normalizarClave(comentarioCubre);
  if (!limp) return "";

  const exacto = usuariosActivos.find((u) => normalizarClave(u) === limp);
  if (exacto) return exacto;

  // Buscar usuario activo cuyo nombre completo o de pila aparezca dentro del comentario (ej. "ARMANDO OLVERA CUBRIRA...")
  const matchUsuario = usuariosActivos.find((u) => {
    const uNorm = normalizarClave(u);
    if (!uNorm) return false;
    if (limp.includes(uNorm) || uNorm.includes(limp)) return true;
    const tokens = uNorm.split(/\s+/).filter((t) => t.length >= 4);
    return tokens.length >= 2 && tokens.every((tk) => limp.includes(tk));
  });
  if (matchUsuario) return matchUsuario;

  // Si viene frase como "ARMANDO OLVERA CUBRIRA EL DIA...", tomar la parte antes de "CUBR" o "Cubre"
  const antesCubrir = limp.split(/\bCUBR[AIÓE]?[A-Z]*\b/)[0]?.trim();
  if (antesCubrir) {
    const parcial = usuariosActivos.find((u) => normalizarClave(u).includes(antesCubrir));
    return parcial || antesCubrir;
  }

  return limp;
}

export async function resolverEntranteSugeridoTurno(
  turnoSeleccionado: TipoTurno | "",
  responsableSaliente: string,
  usuariosActivos: string[]
): Promise<SugerenciaEntranteTurno | null> {
  if (!turnoSeleccionado) return null;

  const hoy = fechaHoyIsoLocal();
  const salienteNorm = normalizarClave(responsableSaliente);

  const [resRol, resVac] = await Promise.all([
    supabase
      .from("rol_turnos")
      .select("empleado, turno, fecha")
      .eq("fecha", hoy),
    supabase
      .from("vacaciones_solicitudes")
      .select("empleado_nombre, comentarios, fecha_inicio, fecha_fin, estatus")
      .neq("estatus", "CANCELADA")
      .lte("fecha_inicio", hoy)
      .gte("fecha_fin", hoy),
  ]);

  if (resRol.error || !Array.isArray(resRol.data)) return null;

  const filasTurno = (resRol.data as Array<{ empleado?: string; turno?: string }>).filter(
    (fila) => coincideTurnoConRol(fila.turno, turnoSeleccionado)
  );

  if (filasTurno.length === 0) return null;

  const vacActivas = !resVac.error && Array.isArray(resVac.data)
    ? (resVac.data as Array<{
        empleado_nombre?: string;
        comentarios?: string;
      }>)
    : [];

  for (const fila of filasTurno) {
    const rawEmp = (fila.empleado || "").trim();
    if (!rawEmp) continue;

    const matchUsuario =
      usuariosActivos.find((u) => normalizarClave(u) === normalizarClave(rawEmp)) ||
      usuariosActivos.find((u) => {
        const uNorm = normalizarClave(u);
        const eNorm = normalizarClave(rawEmp);
        return uNorm.startsWith(eNorm + " ") || uNorm.includes(" " + eNorm);
      }) ||
      limpiarNombre(rawEmp);

    if (normalizarClave(matchUsuario) === salienteNorm) continue;

    const vacMatch = vacActivas.find((v) => {
      const vNorm = normalizarClave(v.empleado_nombre);
      const eNorm = normalizarClave(rawEmp);
      const mNorm = normalizarClave(matchUsuario);
      return (
        (eNorm && (vNorm === eNorm || vNorm.includes(eNorm))) ||
        (mNorm && (vNorm === mNorm || vNorm.includes(mNorm)))
      );
    });

    if (vacMatch) {
      const cubreExtraido = extraerCoberturaDesdeUsuarios(
        vacMatch.comentarios || "",
        usuariosActivos
      );
      if (cubreExtraido && normalizarClave(cubreExtraido) !== salienteNorm) {
        return {
          nombreSugerido: cubreExtraido,
          candidatoRol: matchUsuario,
          enVacaciones: true,
          cubrePorVacaciones: cubreExtraido,
          detalle: `${matchUsuario} está de vacaciones hoy; cubre ${cubreExtraido}.`,
        };
      }
      return {
        nombreSugerido: "",
        candidatoRol: matchUsuario,
        enVacaciones: true,
        cubrePorVacaciones: "",
        detalle: `${matchUsuario} está de vacaciones hoy y no se registró quién cubre.`,
      };
    }

    return {
      nombreSugerido: matchUsuario,
      candidatoRol: matchUsuario,
      enVacaciones: false,
      cubrePorVacaciones: "",
      detalle: `Asignado en rol_turnos hoy para este turno: ${matchUsuario}.`,
    };
  }

  return null;
}

export async function listarResponsablesTurno(): Promise<string[]> {
  const { data, error } = await supabase
    .from("turno_responsables")
    .select("nombre")
    .eq("activo", true)
    .order("nombre", { ascending: true });

  if (!error && data && data.length > 0) {
    return data.map((r) => limpiarNombre(r.nombre)).filter(Boolean);
  }

  // Semilla inicial desde GAS si la tabla está recién creada en 0
  try {
    const resGas = await apiTurno<{ success: boolean; responsables?: string[] }>(
      "getTurnoResponsables",
      {},
      15000
    );
    if (resGas.success && Array.isArray(resGas.responsables) && resGas.responsables.length > 0) {
      const limpios = Array.from(
        new Set(resGas.responsables.map((n) => limpiarNombre(n)).filter(Boolean))
      );
      if (limpios.length > 0) {
        await supabase
          .from("turno_responsables")
          .upsert(
            limpios.map((nombre) => ({ nombre, activo: true })),
            { onConflict: "nombre" }
          );
        return limpios.sort();
      }
    }
  } catch {
    // Continuar sin bloquear si GAS no responde
  }

  return data ? data.map((r) => limpiarNombre(r.nombre)).filter(Boolean) : [];
}

// CREATE (Atómico + Idempotente en Supabase + Sincronización con GAS)
export async function guardarCambioTurnoCompleto(input: NuevoCambioTurnoInput): Promise<{
  registro: CambioTurnoRegistro;
  gasOk: boolean;
  gasMensaje: string;
}> {
  const sesion = obtenerUsuarioSesionTurno();
  const saliente = limpiarNombre(input.responsableSaliente || sesion.nombre);
  const entrante = limpiarNombre(input.responsableEntrante);

  if (!input.turno || !saliente || !entrante) {
    throw new Error("Completa Turno, Responsable Saliente y Responsable Entrante");
  }
  if (saliente === entrante) {
    throw new Error("El Responsable Saliente y Entrante no pueden ser la misma persona");
  }

  const pathsSubidos: string[] = [];
  let rampaUrl: string | null = null;
  let inspectUrl: string | null = null;
  let paqueteriaUrl: string | null = null;

  try {
    const carpeta = `${new Date().toISOString().slice(0, 10)}/${input.idempotencyKey}`;

    const [rRampa, rInspect, rPaq] = await Promise.all([
      subirFotoStorage(input.fotoRampaB64, carpeta, "rampa"),
      subirFotoStorage(input.fotoInspectB64, carpeta, "inspect"),
      subirFotoStorage(input.fotoPaqueteriaB64, carpeta, "paqueteria"),
    ]);

    if (rRampa.path) pathsSubidos.push(rRampa.path);
    if (rInspect.path) pathsSubidos.push(rInspect.path);
    if (rPaq.path) pathsSubidos.push(rPaq.path);

    rampaUrl = rRampa.url;
    inspectUrl = rInspect.url;
    paqueteriaUrl = rPaq.url;

    // Transacción ACID atómica en PostgreSQL
    const { data, error } = await supabase.rpc("registrar_cambio_turno_atomico", {
      p_idempotency_key: input.idempotencyKey,
      p_turno: input.turno,
      p_responsable_saliente: saliente,
      p_responsable_entrante: entrante,
      p_gins_realizados: Math.max(0, Math.floor(Number(input.ginsRealizados) || 0)),
      p_gins_pendientes: input.ginsPendientes || "",
      p_incidencias: input.incidencias || "",
      p_tareas_pendientes: input.tareasPendientes || "",
      p_comentarios: input.comentarios || "",
      p_foto_rampa_url: rampaUrl,
      p_foto_inspect_url: inspectUrl,
      p_foto_paqueteria_url: paqueteriaUrl,
      p_usuario_uid: sesion.uid,
      p_usuario_email: sesion.email,
    });

    if (error || !data) {
      throw new Error(error?.message || "No se pudo confirmar la transacción en Supabase");
    }

    const registro = data as CambioTurnoRegistro;

    // Doble escritura hacia GAS (Sheets + Telegram + Correos) sin perder ninguna función
    let gasOk = false;
    let gasMensaje = "";
    try {
      const payloadGas = {
        turno: registro.turno,
        responsableSaliente: registro.responsable_saliente,
        responsableEntrante: registro.responsable_entrante,
        incidencias: registro.incidencias,
        tareasPendientes: registro.tareas_pendientes,
        comentarios: registro.comentarios,
        ginsRealizados: String(registro.gins_realizados),
        ginsPendientes: registro.gins_pendientes,
        fotoRampa: input.fotoRampaB64,
        fotoInspect: input.fotoInspectB64,
        fotoPaqueteria: input.fotoPaqueteriaB64,
      };
      const resGas = await apiTurno<{ success: boolean; message?: string }>(
        "guardarCambioTurno",
        payloadGas
      );
      gasOk = !!resGas.success;
      gasMensaje = resGas.message || (gasOk ? "Sincronizado con Sheets/Telegram" : "GAS reportó error");
    } catch (e) {
      gasOk = false;
      gasMensaje = (e as Error).message || "Error de red con GAS";
    }

    await supabase.rpc("marcar_sincronizado_gas_turno", {
      p_id: registro.id,
      p_sincronizado: gasOk,
      p_respuesta: gasMensaje,
    });

    return {
      registro: { ...registro, sincronizado_gas: gasOk, gas_respuesta: gasMensaje },
      gasOk,
      gasMensaje,
    };
  } catch (err) {
    // Rollback manual de archivos en Storage si falló el RPC atómico
    if (pathsSubidos.length > 0) {
      await supabase.storage.from("turno-evidencias").remove(pathsSubidos).catch(() => undefined);
    }
    throw err;
  }
}

// READ: Listar historial desde Supabase
export async function listarHistorialTurnos(limite = 50): Promise<CambioTurnoRegistro[]> {
  const { data, error } = await supabase
    .from("cambios_turno")
    .select("*")
    .eq("eliminado", false)
    .order("created_at", { ascending: false })
    .limit(limite);

  if (error) throw new Error(error.message);
  return (data || []) as CambioTurnoRegistro[];
}

// UPDATE: Reintentar envío a GAS si falló por red
export async function reintentarEnvioGasTurno(reg: CambioTurnoRegistro): Promise<boolean> {
  const resGas = await apiTurno<{ success: boolean; message?: string }>("guardarCambioTurno", {
    turno: reg.turno,
    responsableSaliente: reg.responsable_saliente,
    responsableEntrante: reg.responsable_entrante,
    incidencias: reg.incidencias,
    tareasPendientes: reg.tareas_pendientes,
    comentarios: reg.comentarios,
    ginsRealizados: String(reg.gins_realizados),
    ginsPendientes: reg.gins_pendientes,
    fotoRampa: null,
    fotoInspect: null,
    fotoPaqueteria: null,
  });

  const ok = !!resGas.success;
  await supabase.rpc("marcar_sincronizado_gas_turno", {
    p_id: reg.id,
    p_sincronizado: ok,
    p_respuesta: resGas.message || (ok ? "Reenviado OK" : "Error al reenviar"),
  });
  return ok;
}

// DELETE lógico (Auditoría preservada)
export async function eliminarCambioTurnoLogico(id: string): Promise<void> {
  const { error } = await supabase
    .from("cambios_turno")
    .update({ eliminado: true })
    .eq("id", id);
  if (error) throw new Error(error.message);
}