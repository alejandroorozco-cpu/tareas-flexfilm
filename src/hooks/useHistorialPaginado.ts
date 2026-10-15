import { useCallback, useState } from "react";
import { obtenerPaginaHistorial } from "@/lib/firestore";
import type { Tarea } from "@/types";

export interface FiltrosHistorial {
  fechaDesde: number | null;
  fechaHasta: number | null;
  operador: string | "todos";
  asignador: string | "todos";
  estatus: "todas" | "finalizada" | "cancelada";
  busqueda: string;
}

export function useHistorialPaginado() {
  const [items, setItems] = useState<Tarea[]>([]);
  const [ultimoDoc, setUltimoDoc] = useState<any | null>(null);
  const [hayMas, setHayMas] = useState(true);
  const [cargando, setCargando] = useState(false);
  const [inicializado, setInicializado] = useState(false);

  const cargarMas = useCallback(async () => {
    if (cargando || !hayMas) return;
    setCargando(true);
    try {
      const { items: nuevos, ultimoDoc: ult, hayMas: mas } =
        await obtenerPaginaHistorial(ultimoDoc, 10);
      setItems((prev) => {
        const mapa = new Map<string, Tarea>();
        prev.forEach((t) => mapa.set(t.numero, t));
        nuevos.forEach((t) => mapa.set(t.numero, t));
        return Array.from(mapa.values());
      });
      setUltimoDoc(ult);
      setHayMas(mas);
      setInicializado(true);
    } catch (e) {
      console.error(e);
    } finally {
      setCargando(false);
    }
  }, [ultimoDoc, hayMas, cargando]);

  const reset = useCallback(() => {
    setItems([]);
    setUltimoDoc(null);
    setHayMas(true);
    setInicializado(false);
  }, []);

  return { items, hayMas, cargando, inicializado, cargarMas, reset };
}

/**
 * Aplica filtros en memoria (los items ya cargados).
 * Retorna los items filtrados + conteo.
 */
export function aplicarFiltros(items: Tarea[], f: FiltrosHistorial): Tarea[] {
  return items.filter((t) => {
    // Rango de fecha (usa finalizadaEn o creadaEn como fallback)
    const fecha = t.finalizadaEn ?? t.creadaEn;
    if (f.fechaDesde !== null && fecha < f.fechaDesde) return false;
    if (f.fechaHasta !== null && fecha > f.fechaHasta) return false;

    // Operador (quien la ejecutó)
    if (f.operador !== "todos" && t.asignadoA !== f.operador) return false;

    // Asignador (quien la creó)
    if (f.asignador !== "todos" && t.asignadoPor !== f.asignador) return false;

    // Estatus
    if (f.estatus !== "todas" && t.estatus !== f.estatus) return false;

    // Búsqueda libre
    if (f.busqueda.trim()) {
      const q = f.busqueda.toLowerCase();
      const match =
        t.numero.toLowerCase().includes(q) ||
        t.titulo.toLowerCase().includes(q) ||
        t.descripcion.toLowerCase().includes(q) ||
        t.montacargas.toLowerCase().includes(q);
      if (!match) return false;
    }

    return true;
  });
}
