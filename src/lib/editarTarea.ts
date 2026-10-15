// ============================================================
// Edicion de tareas + utilidades
// ============================================================
import { doc, getDoc, updateDoc, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import type { Tarea } from "@/types";

/**
 * Edita los campos basicos de una tarea activa.
 * NO permite editar numero, cronometro, ni fotos.
 */
export interface DatosEditarTarea {
  titulo: string;
  descripcion: string;
  montacargas: string;
  asignadoA?: string; // solo si se reasigna
  colorTarjeta?: string; // solo si se reasigna
}

export async function editarTarea(
  numero: string,
  datos: DatosEditarTarea
): Promise<void> {
  const ref = doc(db, "tareas_activas", numero);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    throw new Error("Tarea no encontrada");
  }

  const cambios: Partial<Tarea> = {
    titulo: datos.titulo,
    descripcion: datos.descripcion,
    montacargas: datos.montacargas,
  };

  if (datos.asignadoA) cambios.asignadoA = datos.asignadoA;
  if (datos.colorTarjeta) cambios.colorTarjeta = datos.colorTarjeta;

  await updateDoc(ref, cambios);
}

/**
 * Reinicia el contador de tareas a 0.
 * Solo admin.
 */
export async function reiniciarContadorTareas(): Promise<void> {
  await updateDoc(doc(db, "config", "sistema"), {
    ultimoNumeroTarea: 0,
  });
}

/**
 * Reinicia el contador de incidencias a 0.
 * Solo admin.
 */
export async function reiniciarContadorIncidencias(): Promise<void> {
  await updateDoc(doc(db, "config", "sistema"), {
    ultimoNumeroIncidencia: 0,
  });
}
