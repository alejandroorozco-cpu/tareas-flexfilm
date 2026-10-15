import { useEffect, useState } from "react";
import { useServerTime } from "./useServerTime";

/**
 * Devuelve el tiempo transcurrido en ms, actualizado cada segundo.
 * Usa la hora del SERVIDOR para evitar desfases entre dispositivos.
 */
export function useCronometro(
  ultimoInicioMs: number | null,
  tiempoAcumuladoMs: number,
  corriendo: boolean
): number {
  const [, setTick] = useState(0);
  const ahora = useServerTime();

  useEffect(() => {
    if (!corriendo) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [corriendo]);

  if (!corriendo || !ultimoInicioMs) {
    return tiempoAcumuladoMs;
  }

  const delta = ahora - ultimoInicioMs;
  return tiempoAcumuladoMs + Math.max(0, delta);
}
