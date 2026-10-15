import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Catalogos } from "@/types";

const CATALOGOS_INICIALES: Catalogos = {
  departamentos: ["Almacén"],
  turnos: ["Central"],
  puestos: ["Officer Store", "Montacargas", "Operador"],
  lineas: ["Línea 10", "Línea 9"],
  actualizadoEn: 0,
};

export function useCatalogos() {
  const [catalogos, setCatalogos] = useState<Catalogos>(CATALOGOS_INICIALES);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "config", "catalogos"), (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Catalogos;
        setCatalogos({
          departamentos: data.departamentos ?? [],
          turnos: data.turnos ?? [],
          puestos: data.puestos ?? [],
          lineas: data.lineas ?? ["Línea 10", "Línea 9"],
          actualizadoEn: data.actualizadoEn ?? 0,
        });
      }
      setCargando(false);
    });
    return () => unsub();
  }, []);

  return { catalogos, cargando };
}
