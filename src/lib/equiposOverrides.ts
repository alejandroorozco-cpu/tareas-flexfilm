// ============================================================
// Overrides de equipos — Firestore
// Guarda: eliminados, editados, QR generados
// ============================================================
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
} from "firebase/firestore";
import { db } from "./firebase";
import type { Equipo, TablaEquipo } from "./equipos";

const COLECCION = "equipos_overrides";

// ------------------------------------------------------------
// Generar ID de override: "procesos__Bascula camionera"
// ------------------------------------------------------------
function idOverride(tabla: TablaEquipo, tag: string): string {
  // Sanitizar el tag (quitar / y caracteres raros)
  const tagLimpio = tag.replace(/\//g, "_").replace(/[.#$[\]]/g, "_");
  return `${tabla}__${tagLimpio}`;
}

// ------------------------------------------------------------
// Override completo (o null si no existe)
// ------------------------------------------------------------
export interface RegistroCalibracionEquipo {
  fecha: string;
  tecnico: string;
  resultado: "aprobado" | "condicional" | "rechazado";
  notas?: string;
  foto?: string;
  certificados?: string[];
  registradoEn: number;
  registradoPor: string;
  registradoPorNombre: string;
}

export interface OverrideEquipo {
  id: string;
  tabla: TablaEquipo;
  tag: string;
  // Eliminación
  eliminado?: boolean;
  eliminadoEn?: number;
  eliminadoPor?: string;
  eliminadoPorNombre?: string;
  // Edición
  nombre?: string;
  numeroSerie?: string;
  tipo?: string;
  alcanceMedicion?: string;
  exactitudRequerida?: string;
  efectosLocales?: string;
  efectosFinales?: string;
  frecuencia?: string;
  justificacion?: string;
  ejecutante?: string;
  fechaVerificacion?: string;
  fechaProximaVerificacion?: string;
  referencia?: string;
  editadoEn?: number;
  editadoPor?: string;
  editadoPorNombre?: string;
  // QR
  qrUrl?: string;
  qrGeneradoEn?: number;
  qrGeneradoPor?: string;
  qrGeneradoPorNombre?: string;
  // Foto + certificados
  foto?: string;
  certificados?: string[];
  // Calibraciones
  fechaUltimaCalibracion?: string;
  historialCalibraciones?: RegistroCalibracionEquipo[];
}

// ------------------------------------------------------------
// Cargar TODOS los overrides (una sola vez)
// ------------------------------------------------------------
export async function cargarTodosOverrides(): Promise<
  Record<string, OverrideEquipo>
> {
  const snap = await getDocs(collection(db, COLECCION));
  const mapa: Record<string, OverrideEquipo> = {};
  snap.docs.forEach((d) => {
    mapa[d.id] = d.data() as OverrideEquipo;
  });
  return mapa;
}

// ------------------------------------------------------------
// Obtener override de un equipo específico.
// Si no existe con la tabla actual, busca en CUALQUIER tabla
// (para evitar duplicados cuando el equipo cambió de tabla).
// ------------------------------------------------------------
export async function obtenerOverride(
  tabla: TablaEquipo,
  tag: string
): Promise<OverrideEquipo | null> {
  // 1. Buscar con la tabla específica
  const id = idOverride(tabla, tag);
  const snap = await getDoc(doc(db, COLECCION, id));
  if (snap.exists()) return snap.data() as OverrideEquipo;

  // 2. Fallback: buscar en todas las colecciones por tag
  const todas = await getDocs(collection(db, COLECCION));
  for (const d of todas.docs) {
    const data = d.data() as OverrideEquipo;
    if (data.tag === tag) {
      return data;
    }
  }

  return null;
}

// ------------------------------------------------------------
// Eliminar equipo (soft delete)
// ------------------------------------------------------------
export async function eliminarEquipo(
  tabla: TablaEquipo,
  tag: string,
  usuario: { uid: string; nombre: string }
): Promise<void> {
  const id = idOverride(tabla, tag);
  const ref = doc(db, COLECCION, id);

  const snap = await getDoc(ref);
  if (snap.exists()) {
    await updateDoc(ref, {
      eliminado: true,
      eliminadoEn: Date.now(),
      eliminadoPor: usuario.uid,
      eliminadoPorNombre: usuario.nombre,
    });
  } else {
    await setDoc(ref, {
      id,
      tabla,
      tag,
      eliminado: true,
      eliminadoEn: Date.now(),
      eliminadoPor: usuario.uid,
      eliminadoPorNombre: usuario.nombre,
    });
  }
}

// ------------------------------------------------------------
// Restaurar equipo
// ------------------------------------------------------------
export async function restaurarEquipo(
  tabla: TablaEquipo,
  tag: string
): Promise<void> {
  const id = idOverride(tabla, tag);
  await updateDoc(doc(db, COLECCION, id), {
    eliminado: false,
  });
}

// ------------------------------------------------------------
// Guardar edición
// ------------------------------------------------------------
export async function editarEquipo(
  tabla: TablaEquipo,
  tag: string,
  cambios: Partial<Equipo>,
  usuario: { uid: string; nombre: string }
): Promise<void> {
  const id = idOverride(tabla, tag);
  const ref = doc(db, COLECCION, id);

  const snap = await getDoc(ref);
  const payload: any = {
    ...cambios,
    editadoEn: Date.now(),
    editadoPor: usuario.uid,
    editadoPorNombre: usuario.nombre,
  };

  if (snap.exists()) {
    await updateDoc(ref, payload);
  } else {
    await setDoc(ref, {
      id,
      tabla,
      tag,
      ...payload,
    });
  }
}

// ------------------------------------------------------------
// Guardar QR generado
// ------------------------------------------------------------
export async function guardarQrEquipo(
  tabla: TablaEquipo,
  tag: string,
  qrUrl: string,
  usuario: { uid: string; nombre: string }
): Promise<void> {
  const id = idOverride(tabla, tag);
  const ref = doc(db, COLECCION, id);

  const payload = {
    qrUrl,
    qrGeneradoEn: Date.now(),
    qrGeneradoPor: usuario.uid,
    qrGeneradoPorNombre: usuario.nombre,
  };

  const snap = await getDoc(ref);
  if (snap.exists()) {
    await updateDoc(ref, payload);
  } else {
    await setDoc(ref, {
      id,
      tabla,
      tag,
      ...payload,
    });
  }
}

// ------------------------------------------------------------
// Fusionar Equipo + Override
// Devuelve el equipo con los cambios aplicados
// ------------------------------------------------------------
export function fusionarEquipo(
  equipo: Equipo,
  override: OverrideEquipo | null
): Equipo & { _override?: OverrideEquipo } {
  if (!override) return equipo;

  const fusionado: any = { ...equipo };

  // Aplicar solo los campos editados (los que existen en override)
  const campos: (keyof Equipo)[] = [
    "nombre",
    "numeroSerie",
    "tipo",
    "alcanceMedicion",
    "exactitudRequerida",
    "efectosLocales",
    "efectosFinales",
    "frecuencia",
    "justificacion",
    "ejecutante",
    "fechaVerificacion",
    "fechaProximaVerificacion",
    "referencia",
  ];

  campos.forEach((c) => {
    if (override[c] !== undefined && override[c] !== "") {
      fusionado[c] = override[c];
    }
  });

  // Foto y certificados (no están en Equipo pero los agregamos)
  if (override.foto) fusionado.foto = override.foto;
  if (override.certificados && override.certificados.length > 0) {
    fusionado.certificados = override.certificados;
  }

  fusionado._override = override;
  return fusionado;
}
// ------------------------------------------------------------
// Registrar calibración
// ------------------------------------------------------------
export async function registrarCalibracion(
  tabla: TablaEquipo,
  tag: string,
  registro: Omit<RegistroCalibracionEquipo, "registradoEn" | "registradoPor" | "registradoPorNombre">,
  usuario: { uid: string; nombre: string }
): Promise<void> {
  const id = idOverride(tabla, tag);
  const ref = doc(db, COLECCION, id);

  const snap = await getDoc(ref);
  const actual = snap.exists() ? (snap.data() as OverrideEquipo) : null;
  const historial = actual?.historialCalibraciones || [];

  const nuevoRegistro: RegistroCalibracionEquipo = {
    ...registro,
    registradoEn: Date.now(),
    registradoPor: usuario.uid,
    registradoPorNombre: usuario.nombre,
  };

  const payload: any = {
    fechaUltimaCalibracion: registro.fecha,
    historialCalibraciones: [...historial, nuevoRegistro],
    editadoEn: Date.now(),
    editadoPor: usuario.uid,
    editadoPorNombre: usuario.nombre,
  };

  if (snap.exists()) {
    await updateDoc(ref, payload);
  } else {
    await setDoc(ref, {
      id,
      tabla,
      tag,
      ...payload,
    });
  }
}

// ------------------------------------------------------------
// Calcular próxima fecha según frecuencia
// ------------------------------------------------------------
export function calcularProximaFecha(
  fechaISO: string,
  frecuencia: string
): string {
  if (!fechaISO || !frecuencia) return "";

  const fecha = new Date(fechaISO + "T12:00:00");
  const frec = frecuencia.toLowerCase().trim();

  let meses = 0;
  let dias = 0;

  if (frec.includes("anual") || frec.includes("year")) {
    meses = 12;
  } else if (frec.includes("semestral")) {
    meses = 6;
  } else if (frec.includes("trimestral")) {
    meses = 3;
  } else if (frec.includes("bimestral")) {
    meses = 2;
  } else if (frec.includes("mensual") || frec.includes("month")) {
    meses = 1;
  } else if (frec.includes("semanal") || frec.includes("week")) {
    dias = 7;
  } else if (frec.includes("diaria") || frec.includes("diario")) {
    dias = 1;
  } else {
    // Default: anual
    meses = 12;
  }

  if (meses > 0) {
    fecha.setMonth(fecha.getMonth() + meses);
  }
  if (dias > 0) {
    fecha.setDate(fecha.getDate() + dias);
  }

  return fecha.toISOString().split("T")[0];
}

// ------------------------------------------------------------
// Formatear fecha ISO a DD/MM/YYYY
// ------------------------------------------------------------
export function formatearFechaISO(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}
