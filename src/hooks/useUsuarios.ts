import { useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Usuario } from "@/types";

/**
 * Suscripción a users/. Con 15 usuarios, esto son 15 lecturas iniciales
 * y luego 1 por cambio. Perfectamente barato.
 */
export function useUsuarios() {
  const [usuarios, setUsuarios] = useState<Record<string, Usuario>>({});
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, "users"), (snap) => {
      const map: Record<string, Usuario> = {};
      snap.docs.forEach((d) => {
        map[d.id] = { uid: d.id, ...(d.data() as Omit<Usuario, "uid">) };
      });
      setUsuarios(map);
      setCargando(false);
    });
    return () => unsub();
  }, []);

  return { usuarios, cargando };
}
