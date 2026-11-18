// src/features/scrap/hooks/useCatalogos.ts
import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import type { CampoTransporte } from "../types";
import { CAJAS_INICIALES, PLACAS_INICIALES, CONDUCTORES_INICIALES } from "../constants";
import { listarCatalogosTransporte, agregarCatalogoTransporte } from "../services/scrapService";

export function useCatalogos() {
  const [cajas, setCajas] = useState<string[]>(CAJAS_INICIALES);
  const [placas, setPlacas] = useState<string[]>(PLACAS_INICIALES);
  const [conductores, setConductores] = useState<string[]>(CONDUCTORES_INICIALES);

  const cargarCatalogos = useCallback(async () => {
    try {
      const items = await listarCatalogosTransporte();
      if (items.length > 0) {
        const cajasDB = items.filter((i) => i.tipo === "caja_no").map((i) => i.valor);
        const placasDB = items.filter((i) => i.tipo === "placas_caja").map((i) => i.valor);
        const conductoresDB = items.filter((i) => i.tipo === "conductor").map((i) => i.valor);

        if (cajasDB.length > 0) setCajas(Array.from(new Set([...CAJAS_INICIALES, ...cajasDB])));
        if (placasDB.length > 0) setPlacas(Array.from(new Set([...PLACAS_INICIALES, ...placasDB])));
        if (conductoresDB.length > 0) setConductores(Array.from(new Set([...CONDUCTORES_INICIALES, ...conductoresDB])));
      }
    } catch {
      // Mantiene valores iniciales como respaldo si falla la red
    }
  }, []);

  useEffect(() => {
    cargarCatalogos();
  }, [cargarCatalogos]);

  async function agregarOpcion(campo: CampoTransporte, valor: string, setDato: (val: string) => void) {
    const valorLimpio = valor.trim().toUpperCase();
    if (!valorLimpio) return;

    try {
      await agregarCatalogoTransporte(campo, valorLimpio);

      if (campo === "caja_no" && !cajas.includes(valorLimpio)) {
        setCajas((prev) => [...prev, valorLimpio]);
      }
      if (campo === "placas_caja" && !placas.includes(valorLimpio)) {
        setPlacas((prev) => [...prev, valorLimpio]);
      }
      if (campo === "conductor" && !conductores.includes(valorLimpio)) {
        setConductores((prev) => [...prev, valorLimpio]);
      }

      setDato(valorLimpio);
      toast.success("Opción guardada permanentemente");
    } catch (e: any) {
      toast.error("Error al guardar opción: " + e.message);
    }
  }

  return {
    cajas,
    placas,
    conductores,
    agregarOpcion,
  };
}