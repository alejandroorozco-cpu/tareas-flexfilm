import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { db } from "./firebase";
import type { Catalogos } from "@/types";

const CATALOGOS_REF = () => doc(db, "config", "catalogos");

const CATALOGOS_INICIALES: Catalogos = {
  departamentos: ["Almacén"],
  turnos: ["Central"],
  puestos: ["Officer Store", "Montacargas", "Operador"],
  lineas: ["Línea 10", "Línea 9"],
  actualizadoEn: Date.now(),
};

export async function obtenerCatalogos(): Promise<Catalogos> {
  const snap = await getDoc(CATALOGOS_REF());
  if (!snap.exists()) {
    await setDoc(CATALOGOS_REF(), CATALOGOS_INICIALES);
    return CATALOGOS_INICIALES;
  }
  const data = snap.data() as Catalogos;
  return {
    departamentos: data.departamentos ?? [],
    turnos: data.turnos ?? [],
    puestos: data.puestos ?? [],
    lineas: data.lineas ?? ["Línea 10", "Línea 9"],
    actualizadoEn: data.actualizadoEn ?? Date.now(),
  };
}

export async function agregarValorCatalogo(
  tipo: "departamentos" | "turnos" | "puestos" | "lineas",
  valor: string
): Promise<void> {
  const valorLimpio = valor.trim();
  if (!valorLimpio) return;
  const actuales = await obtenerCatalogos();
  const listaActual = actuales[tipo] ?? [];
  if (listaActual.includes(valorLimpio)) return;
  const nuevos = [...listaActual, valorLimpio];
  await updateDoc(CATALOGOS_REF(), {
    [tipo]: nuevos,
    actualizadoEn: Date.now(),
  });
}

export async function eliminarValorCatalogo(
  tipo: "departamentos" | "turnos" | "puestos" | "lineas",
  valor: string
): Promise<void> {
  const actuales = await obtenerCatalogos();
  const listaActual = actuales[tipo] ?? [];
  const nuevos = listaActual.filter((v) => v !== valor);
  await updateDoc(CATALOGOS_REF(), {
    [tipo]: nuevos,
    actualizadoEn: Date.now(),
  });
}
