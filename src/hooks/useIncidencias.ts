import { useEffect, useState } from "react";
import {
  collection,
  onSnapshot,
  query,
  orderBy,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Incidencia } from "@/types";

export function useIncidencias() {
  const [items, setItems] = useState<Incidencia[]>([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    const q = query(
      collection(db, "incidencias"),
      orderBy("creadaEn", "desc")
    );
    const unsub = onSnapshot(q, (snap) => {
      setItems(snap.docs.map((d) => d.data() as Incidencia));
      setCargando(false);
    });
    return () => unsub();
  }, []);

  return { items, cargando };
}
