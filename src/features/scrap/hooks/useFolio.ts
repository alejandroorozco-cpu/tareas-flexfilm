// src/features/scrap/hooks/useFolio.ts
import { useState, useEffect, useRef, useCallback } from "react";
import { calcularFolioDelDia } from "../services/scrapService";

export function useFolio() {
  const [folio, setFolio] = useState("");
  const yaCalculado = useRef(false);

  const calcular = useCallback(async () => {
    try {
      const nuevoFolio = await calcularFolioDelDia(new Date());
      setFolio(nuevoFolio);
    } catch {
      setFolio("");
    }
  }, []);

  useEffect(() => {
    if (yaCalculado.current) return;
    yaCalculado.current = true;
    calcular();
  }, [calcular]);

  // Nueva función para forzar el recálculo tras un guardado exitoso
  const recargarFolio = useCallback(() => {
    calcular();
  }, [calcular]);

  return { folio, recargarFolio };
}
