// ============================================================
// Helpers para reportes
// ============================================================
import {
  collection,
  getDocs,
  query,
  where,
  orderBy,
} from "firebase/firestore";
import { db } from "./firebase";
import type { Tarea } from "@/types";

/**
 * Obtiene TODAS las tareas del historico en un rango de fechas.
 * No usa paginacion. Cuidado con rangos muy grandes.
 */
export async function obtenerTareasEnRango(
  inicio: number,
  fin: number
): Promise<Tarea[]> {
  const q = query(
    collection(db, "tareas_historico"),
    where("finalizadaEn", ">=", inicio),
    where("finalizadaEn", "<=", fin),
    orderBy("finalizadaEn", "desc")
  );

  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as Tarea);
}

/**
 * Obtiene TODAS las tareas activas (sin paginacion).
 */
export async function obtenerTodasTareasActivas(): Promise<Tarea[]> {
  const q = query(collection(db, "tareas_activas"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as Tarea);
}
