import { useEffect } from "react";
import { useUsuarios } from "@/hooks/useUsuarios";
import { marcarNoVolvio } from "@/lib/firestore";

/**
 * Al montar, revisa si alguien paso 40 min en comida y lo marca.
 * Se ejecuta en el cliente (cualquier usuario logueado).
 */
export function useAutoMarcarNoVolvio() {
  const { usuarios } = useUsuarios();

  useEffect(() => {
    const ahora = Date.now();
    const UMBRAL = 40 * 60 * 1000;

    Object.values(usuarios).forEach((u) => {
      if (
        u.estatus === "comida" &&
        u.comidaFin &&
        ahora > u.comidaFin + UMBRAL - 30 * 60 * 1000
      ) {
        // Si ya paso mas de 40 min desde que empezo la comida
        // (comidaFin = inicio + 30 min; + 10 min de gracia)
        if (ahora > u.comidaFin + 10 * 60 * 1000) {
          marcarNoVolvio(u.uid).catch(() => {});
        }
      }
    });
  }, [usuarios]);
}
