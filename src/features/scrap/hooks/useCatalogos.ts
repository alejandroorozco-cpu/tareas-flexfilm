// src/features/scrap/hooks/useCatalogos.ts
import { useState } from "react";
import { toast } from "sonner";
import type { CampoTransporte } from "../types";
import { CAJAS_INICIALES, PLACAS_INICIALES, CONDUCTORES_INICIALES } from "../constants";

export function useCatalogos() {
  const [cajas, setCajas] = useState<string[]>(CAJAS_INICIALES);
  const [placas, setPlacas] = useState<string[]>(PLACAS_INICIALES);
  const [conductores, setConductores] = useState<string[]>(CONDUCTORES_INICIALES);

  /**
   * Agrega una nueva opcion a la lista correspondiente.
   * (Reemplaza el prompt() nativo que estaba en el componente original).
   */
  function agregarOpcion(campo: CampoTransporte, valor: string, setDato: (val: string) => void) {
    const valorLimpio = valor.trim();
    if (!valorLimpio) return;

    if (campo === "caja_no") {
      if (!cajas.includes(valorLimpio)) setCajas((prev) => [...prev, valorLimpio]);
    }
    if (campo === "placas_caja") {
      if (!placas.includes(valorLimpio)) setPlacas((prev) => [...prev, valorLimpio]);
    }
    if (campo === "conductor") {
      if (!conductores.includes(valorLimpio)) setConductores((prev) => [...prev, valorLimpio]);
    }

    // Auto-selecciona el nuevo valor en el formulario
    setDato(valorLimpio);
    toast.success("Opción agregada");
  }

  return {
    cajas,
    placas,
    conductores,
    agregarOpcion,
  };
}
