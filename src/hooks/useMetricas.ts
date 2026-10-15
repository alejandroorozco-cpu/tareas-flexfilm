import { useMemo } from "react";
import type { Tarea, Usuario } from "@/types";

export interface Metricas {
  tareasHoy: number;
  finalizadasHoy: number;
  enEjecucion: number;
  pausadas: number;
  pendientes: number;
  tiempoTotalMs: number;
  tiempoPromedioMs: number;
  operadorTop: { uid: string; nombre: string; tareas: number } | null;
  porOperador: {
    uid: string;
    nombre: string;
    color: string;
    tareas: number;
    tiempoMs: number;
    autoasignadas: number;
    asignadas: number;
  }[];
  tareasRezagadas: Tarea[];
  topAutoasignadas: {
    uid: string;
    nombre: string;
    color: string;
    autoasignadas: number;
  }[];
}

export function calcularMetricas(
  tareas: Tarea[],
  usuarios: Record<string, Usuario>
): Metricas {
  const ahora = Date.now();
  const inicioHoy = new Date(new Date().setHours(0, 0, 0, 0)).getTime();

  // ============================================================
  // "HOY" = TODAS las tareas creadas hoy (activas + finalizadas + canceladas)
  // Se van sumando conforme se crean. NO bajan al finalizar.
  // ============================================================
  const hoy = tareas.filter((t) => t.creadaEn >= inicioHoy);

  const activas = hoy.filter(
    (t) => t.estatus !== "finalizada" && t.estatus !== "cancelada"
  );
  const finalizadasHoy = hoy.filter((t) => t.estatus === "finalizada");

  const enEjecucion = activas.filter((t) => t.estatus === "en_ejecucion").length;
  const pausadas = activas.filter((t) => t.estatus === "pausada").length;
  const pendientes = activas.filter((t) => t.estatus === "pendiente").length;

  const tiempoTotal = hoy.reduce((acc, t) => acc + t.tiempoAcumuladoMs, 0);
  const totalConTiempo = hoy.filter((t) => t.tiempoAcumuladoMs > 0).length;
  const tiempoPromedio = totalConTiempo > 0 ? tiempoTotal / totalConTiempo : 0;

  const porOperadorMap = new Map<
    string,
    { tareas: number; tiempoMs: number; autoasignadas: number }
  >();

  hoy.forEach((t) => {
    const prev = porOperadorMap.get(t.asignadoA) ?? {
      tareas: 0,
      tiempoMs: 0,
      autoasignadas: 0,
    };
    porOperadorMap.set(t.asignadoA, {
      tareas: prev.tareas + 1,
      tiempoMs: prev.tiempoMs + t.tiempoAcumuladoMs,
      autoasignadas: prev.autoasignadas + (t.autoasignada ? 1 : 0),
    });
  });

  const porOperador = Array.from(porOperadorMap.entries())
    .map(([uid, data]) => ({
      uid,
      nombre: usuarios[uid]?.nombre ?? "—",
      color: usuarios[uid]?.colorTarjeta ?? "#94a3b8",
      tareas: data.tareas,
      tiempoMs: data.tiempoMs,
      autoasignadas: data.autoasignadas,
      asignadas: data.tareas - data.autoasignadas,
    }))
    .sort((a, b) => b.tareas - a.tareas);

  const operadorTop =
    porOperador.length > 0
      ? {
          uid: porOperador[0].uid,
          nombre: porOperador[0].nombre,
          tareas: porOperador[0].tareas,
        }
      : null;

  const topAutoasignadas = [...porOperador]
    .filter((o) => o.autoasignadas > 0)
    .sort((a, b) => b.autoasignadas - a.autoasignadas)
    .slice(0, 5)
    .map((o) => ({
      uid: o.uid,
      nombre: o.nombre,
      color: o.color,
      autoasignadas: o.autoasignadas,
    }));

  const UMBRAL_PENDIENTE = 2 * 60 * 60 * 1000;
  const UMBRAL_EJECUCION = 1 * 60 * 60 * 1000;
  const tareasRezagadas = activas.filter((t) => {
    if (t.estatus === "pendiente") {
      return ahora - t.creadaEn > UMBRAL_PENDIENTE;
    }
    if (t.estatus === "en_ejecucion" && t.ultimoInicioMs) {
      return ahora - t.ultimoInicioMs > UMBRAL_EJECUCION;
    }
    if (t.estatus === "pausada") {
      return ahora - (t.ultimoInicioMs ?? t.creadaEn) > UMBRAL_EJECUCION;
    }
    return false;
  });

  return {
    tareasHoy: hoy.length,
    finalizadasHoy: finalizadasHoy.length,
    enEjecucion,
    pausadas,
    pendientes,
    tiempoTotalMs: tiempoTotal,
    tiempoPromedioMs: tiempoPromedio,
    operadorTop,
    porOperador,
    tareasRezagadas,
    topAutoasignadas,
  };
}

export function useMetricas(
  tareas: Tarea[],
  usuarios: Record<string, Usuario>
): Metricas {
  return useMemo(() => calcularMetricas(tareas, usuarios), [tareas, usuarios]);
}
