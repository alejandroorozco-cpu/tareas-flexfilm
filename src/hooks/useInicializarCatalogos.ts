import { useEffect } from "react";
import { obtenerCatalogos } from "@/lib/catalogos";

export function useInicializarCatalogos() {
  useEffect(() => {
    obtenerCatalogos().catch((e) => {
      console.warn("No se pudieron inicializar los catalogos:", e);
    });
  }, []);
}
