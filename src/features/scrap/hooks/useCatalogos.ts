import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import type { CampoTransporte, Consignatario, LineaTransporte, ChoferPerfil } from "../types";
import { CAJAS_INICIALES, PLACAS_INICIALES, CONDUCTORES_INICIALES } from "../constants";
import {
  listarCatalogosTransporte,
  agregarCatalogoTransporte,
  listarConsignatarios,
  crearConsignatario,
  listarLineasTransporte,
  crearLineaTransporte,
  listarChoferesPerfil,
  guardarChoferPerfil,
} from "../services/scrapService";

export function useCatalogos() {
  const [cajas, setCajas] = useState<string[]>(CAJAS_INICIALES);
  const [placas, setPlacas] = useState<string[]>(PLACAS_INICIALES);
  const [conductores, setConductores] = useState<string[]>(CONDUCTORES_INICIALES);
  const [consignatarios, setConsignatarios] = useState<Consignatario[]>([]);
  const [lineasTransporte, setLineasTransporte] = useState<LineaTransporte[]>([]);
  const [perfilesChofer, setPerfilesChofer] = useState<ChoferPerfil[]>([]);

  const cargarCatalogos = useCallback(async () => {
    try {
      const [items, consigDB, lineasDB, perfilesDB] = await Promise.all([
        listarCatalogosTransporte(),
        listarConsignatarios(),
        listarLineasTransporte(),
        listarChoferesPerfil(),
      ]);

      const cajasDB = items.filter((i) => i.tipo === "caja_no").map((i) => i.valor);
      const placasDB = items.filter((i) => i.tipo === "placas_caja").map((i) => i.valor);
      const conductoresDB = items.filter((i) => i.tipo === "conductor").map((i) => i.valor);
      const nombresPerfiles = perfilesDB.map((p) => p.nombre);

      setCajas(Array.from(new Set([...CAJAS_INICIALES, ...cajasDB])));
      setPlacas(Array.from(new Set([...PLACAS_INICIALES, ...placasDB])));
      setConductores(Array.from(new Set([...CONDUCTORES_INICIALES, ...conductoresDB, ...nombresPerfiles])));
      setConsignatarios(consigDB);
      setLineasTransporte(lineasDB);
      setPerfilesChofer(perfilesDB);
    } catch {
      // Mantiene valores iniciales como respaldo si falla la red
    }
  }, []);

  useEffect(() => {
    cargarCatalogos();
  }, [cargarCatalogos]);

  async function agregarOpcion(
    campo: CampoTransporte,
    valor: string,
    extra?: {
      direccion?: string;
      consignatarioId?: number | null;
      lineaTransporteId?: number | null;
      rfc?: string;
      autorizacion_ambiental?: string;
      vigencia_autorizacion?: string;
      permiso_sct?: string;
      autorizacion_transporte_ambiental?: string;
    },
    onSeleccionar?: (val: string, extraRes?: any) => void
  ) {
    const valorLimpio = valor.trim();
    if (!valorLimpio) return;

    try {
      if (campo === "caja_no" || campo === "placas_caja") {
        const upper = valorLimpio.toUpperCase();
        await agregarCatalogoTransporte(campo, upper);
        if (campo === "caja_no" && !cajas.includes(upper)) setCajas((prev) => [...prev, upper]);
        if (campo === "placas_caja" && !placas.includes(upper)) setPlacas((prev) => [...prev, upper]);
        if (onSeleccionar) onSeleccionar(upper);
      } else if (campo === "conductor") {
        const upper = valorLimpio.toUpperCase();
        const perfil = await guardarChoferPerfil(
          upper,
          extra?.consignatarioId ?? null,
          extra?.lineaTransporteId ?? null
        );
        if (!conductores.includes(upper)) setConductores((prev) => [...prev, upper]);
        setPerfilesChofer((prev) => [...prev.filter((p) => p.nombre !== upper), perfil]);
        if (onSeleccionar) onSeleccionar(upper, perfil);
      } else if (campo === "consignatario") {
        const nuevo = await crearConsignatario(valorLimpio, extra?.direccion || "", {
          rfc: extra?.rfc,
          autorizacion_ambiental: extra?.autorizacion_ambiental,
          vigencia_autorizacion: extra?.vigencia_autorizacion,
        });
        setConsignatarios((prev) => [...prev.filter((c) => c.nombre !== nuevo.nombre), nuevo]);
        if (onSeleccionar) onSeleccionar(nuevo.nombre, nuevo);
      } else if (campo === "linea_transporte") {
        const nueva = await crearLineaTransporte(valorLimpio, {
          rfc: extra?.rfc,
          permiso_sct: extra?.permiso_sct,
          autorizacion_transporte_ambiental: extra?.autorizacion_transporte_ambiental,
          vigencia_autorizacion: extra?.vigencia_autorizacion,
        });
        setLineasTransporte((prev) => [...prev.filter((l) => l.nombre !== nueva.nombre), nueva]);
        if (onSeleccionar) onSeleccionar(nueva.nombre, nueva);
      }

      toast.success("Registro guardado en catálogo");
    } catch (e: any) {
      toast.error("Error al guardar: " + e.message);
    }
  }

  async function vincularChoferConDestino(
    nombreChofer: string,
    consignatarioNombre: string,
    lineaNombre: string
  ) {
    const upper = nombreChofer.trim().toUpperCase();
    if (!upper) return;

    const consig = consignatarios.find((c) => c.nombre === consignatarioNombre);
    const linea = lineasTransporte.find((l) => l.nombre === lineaNombre);

    try {
      const perfil = await guardarChoferPerfil(upper, consig?.id ?? null, linea?.id ?? null);
      setPerfilesChofer((prev) => [...prev.filter((p) => p.nombre !== upper), perfil]);
      toast.success(`Ruta por defecto guardada para ${upper}`);
    } catch (e: any) {
      toast.error("No se pudo vincular chofer: " + e.message);
    }
  }

  return {
    cajas,
    placas,
    conductores,
    consignatarios,
    lineasTransporte,
    perfilesChofer,
    agregarOpcion,
    vincularChoferConDestino,
  };
}