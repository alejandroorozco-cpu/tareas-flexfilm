// ============================================================
// Hook que escucha la sesión de Firebase y carga el perfil
// ============================================================
import { useEffect } from "react";
import { useAuthStore } from "@/store/authStore";
import { escucharSesion, cargarPerfil } from "./authService";

export function useAuthListener() {
  const { setUsuario, setCargando } = useAuthStore();

  useEffect(() => {
    const unsub = escucharSesion(async (user) => {
      if (!user) {
        setUsuario(null);
        setCargando(false);
        return;
      }
      try {
        const perfil = await cargarPerfil(user.uid);
        setUsuario(perfil);
      } catch (e) {
        console.error("Error cargando perfil:", e);
        setUsuario(null);
      } finally {
        setCargando(false);
      }
    });
    return () => unsub();
  }, [setUsuario, setCargando]);
}
