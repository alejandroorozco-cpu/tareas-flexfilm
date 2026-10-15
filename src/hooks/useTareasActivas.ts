import { useEffect, useState } from "react";
import {
  collection,
  onSnapshot,
  query,
  orderBy,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Tarea, Rol } from "@/types";

/**
 * Suscripcion en TIEMPO REAL a tareas_activas.
 * Filtra segun el rol del usuario:
 *  - operador: solo tareas con tipo "montacargas"
 *  - supervisor: todas las tareas (montacargas + supervisor)
 *  - admin: todas
 */
export function useTareasActivas(rol?: Rol) {
  const [tareas, setTareas] = useState<Tarea[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;

    const col = collection(db, "tareas_activas");
    const q = query(col, orderBy("numero", "asc"));

    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!activo) return;
        const mapa = new Map<string, Tarea>();
        snap.docs.forEach((d) => {
          const t = d.data() as Tarea;
          // Normalizar tareas viejas sin campo tipo
          if (!t.tipo) t.tipo = "montacargas";
          mapa.set(t.numero, t);
        });

        let lista = Array.from(mapa.values());

        // Filtrar segun rol
        if (rol === "operador") {
          lista = lista.filter((t) => t.tipo === "montacargas");
        }
        // supervisor y admin ven TODO

        setTareas(lista);
        setCargando(false);
      },
      (err) => {
        if (!activo) return;
        console.error("onSnapshot error:", err);
        setError(err.message);
        setCargando(false);
      }
    );

    return () => {
      activo = false;
      unsub();
    };
  }, [rol]);

  return { tareas, cargando, error };
}
