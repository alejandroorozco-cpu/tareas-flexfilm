import { useEffect } from "react";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";

/**
 * Actualiza el doc `config/tiempo` con la hora del servidor cada 60s.
 * Asi todos los clientes calculan el offset con el mismo reloj.
 */
export function useSincronizarHora() {
  useEffect(() => {
    let cancelado = false;

    async function sincronizar() {
      if (cancelado) return;
      try {
        await setDoc(doc(db, "config", "tiempo"), {
          serverTime: serverTimestamp(),
        });
      } catch (e) {
        // silencioso, no es critico
      }
    }

    sincronizar();
    const id = setInterval(sincronizar, 60000);

    return () => {
      cancelado = true;
      clearInterval(id);
    };
  }, []);
}
