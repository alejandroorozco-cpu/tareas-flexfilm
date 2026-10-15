import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";

/**
 * Hook que devuelve la hora del SERVIDOR de Firestore (no la del dispositivo).
 * Calcula un offset entre el reloj local y el del servidor, y lo aplica.
 *
 * Uso: const ahora = useServerTime(); // devuelve ms
 *
 * Se suscribe a un doc especial `config/tiempo` que mantiene
 * `serverTime` actualizado periodicamente.
 */
export function useServerTime(): number {
  const [offset, setOffset] = useState(0);
  const [, setTick] = useState(0);

  useEffect(() => {
    // Suscribirse al doc de tiempo (serverTimestamp)
    const unsub = onSnapshot(doc(db, "config", "tiempo"), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        // El campo `serverTime` es un serverTimestamp() escrito por el server
        const serverMs = data.serverTime?.toMillis?.();
        if (serverMs) {
          // offset = hora servidor - hora local
          setOffset(serverMs - Date.now());
        }
      }
    });

    // Re-render cada segundo para que el cronometro avance
    const id = setInterval(() => setTick((t) => t + 1), 1000);

    return () => {
      unsub();
      clearInterval(id);
    };
  }, []);

  return Date.now() + offset;
}
