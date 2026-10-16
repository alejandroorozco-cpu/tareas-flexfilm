// ============================================================
// Servicio de Equipos — Lectura del JSON de FO-SGI-016
// ============================================================

export type TablaEquipo = "patrones" | "procesos" | "herramientas";

export interface Equipo {
  tabla: TablaEquipo;
  nombre: string;
  tag: string;
  numeroSerie: string;
  tipo: string;
  alcanceMedicion: string;
  exactitudRequerida: string;
  efectosLocales: string;
  efectosFinales: string;
  frecuencia: string;
  justificacion: string;
  ejecutante: string;
  fechaVerificacion: string;
  fechaProximaVerificacion: string;
  referencia: string;
}

let cache: Equipo[] | null = null;

/**
 * Carga el JSON de equipos (solo una vez, luego cachea en memoria).
 */
export async function cargarEquipos(): Promise<Equipo[]> {
  if (cache) return cache;

  const res = await fetch("/data/equipos.json");
  if (!res.ok) {
    throw new Error(`No se pudo cargar equipos.json: ${res.status}`);
  }

  const data = (await res.json()) as Equipo[];
  cache = data;
  return data;
}

/**
 * Filtra equipos por tabla.
 */
export async function obtenerEquiposPorTabla(
  tabla: TablaEquipo
): Promise<Equipo[]> {
  const todos = await cargarEquipos();
  return todos.filter((e) => e.tabla === tabla);
}

/**
 * Busca un equipo por tabla + TAG (o nombre como fallback).
 */
export async function obtenerEquipoPorTag(
  tabla: TablaEquipo,
  tag: string
): Promise<Equipo | null> {
  const equipos = await obtenerEquiposPorTabla(tabla);
  // Primero por TAG exacto
  const porTag = equipos.find((e) => e.tag === tag);
  if (porTag) return porTag;
  // Fallback: buscar por nombre
  return equipos.find((e) => e.nombre === tag) ?? null;
}