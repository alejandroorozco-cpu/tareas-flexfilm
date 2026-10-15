import { useEffect } from "react";
import { useUsuarios } from "@/hooks/useUsuarios";
import { useAuthStore } from "@/store/authStore";
import { marcarNoVolvio } from "@/lib/firestore";

/**
 * Provider que corre en el layout (para cualquier usuario logueado).
 * Cada 60s revisa si alguien paso el umbral de comida.
 */
export function ModoComidaProvider({ children }: { children: React.ReactNode }) {
  const { usuarios } = useUsuarios();
  const { usuario } = useAuthStore();

  useEffect(() => {
    if (!usuario) return;

    function chequear() {
      const ahora = Date.now();
      Object.values(usuarios).forEach((u) => {
        // Si esta en comida y ya paso comidaFin + 10 min de gracia
        if (
          u.estatus === "comida" &&
          u.comidaFin &&
          ahora > u.comidaFin + 10 * 60 * 1000
        ) {
          marcarNoVolvio(u.uid).catch(() => {});
        }
      });
    }

    chequear();
    const id = setInterval(chequear, 60000);
    return () => clearInterval(id);
  }, [usuarios, usuario]);

  return <>{children}</>;
}
