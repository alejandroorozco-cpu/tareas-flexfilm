// src/features/scrap/hooks/useFolio.ts
import { useState, useEffect, useRef } from "react";
import { calcularFolioDelDia } from "../services/scrapService";

/**
 * Calcula el folio de la remision UNA sola vez al montar.
 * Si el usuario navega entre tabs, NO se recalcula (evita duplicados).
 */
export function useFolio() {
  const [folio, setFolio] = useState("");
  const yaCalculado = useRef(false);

  useEffect(() => {
    // Si ya se calculó, no volver a calcular al re-renderizar
    if (yaCalculado.current) return;
    yaCalculado.current = true;

    async function calcular() {
      try {
        const nuevoFolio = await calcularFolioDelDia(new Date());
        setFolio(nuevoFolio);
      } catch {
        // Si falla, dejar folio vacío y el usuario verá "..."
        setFolio("");
      }
    }
    calcular();
  }, []);

  return folio;
}
