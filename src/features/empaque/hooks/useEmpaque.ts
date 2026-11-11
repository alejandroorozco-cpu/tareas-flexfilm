// src/features/empaque/hooks/useEmpaque.ts
import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import type { MaterialEmpaque, MovimientoEmpaque } from "../types";
import { listarMateriales, listarMovimientos } from "../services/empaqueApi";

export function useEmpaque() {
  const [materiales, setMateriales] = useState<MaterialEmpaque[]>([]);
  const [movimientos, setMovimientos] = useState<MovimientoEmpaque[]>([]);
  const [cargando, setCargando] = useState(true);

  const cargarDatos = useCallback(async () => {
    setCargando(true);
    try {
      const [mats, movs] = await Promise.all([
        listarMateriales(),
        listarMovimientos(),
      ]);
      setMateriales(mats);
      setMovimientos(movs);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Error desconocido";
      toast.error("Error al cargar datos: " + msg);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  return {
    materiales,
    movimientos,
    cargando,
    recargar: cargarDatos,
  };
}