import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Loader2,
  ArrowLeft,
  AlertCircle,
  Package,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import {
  obtenerBascula,
  obtenerBasculaVirgen,
} from "@/lib/basculas";
import type { Bascula } from "@/types";
import { useAuthStore } from "@/store/authStore";
import { FormularioCalibracion } from "./FormularioCalibracion";
import { FichaBascula } from "./FichaBascula";

type Modo = "crear" | "ver" | "editar";

export function PaginaScanBascula() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { usuario } = useAuthStore();

  const [bascula, setBascula] = useState<Bascula | null>(null);
  const [modo, setModo] = useState<Modo>("ver");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const puedeEditar =
    usuario?.rol === "admin" || usuario?.rol === "supervisor";

  const volverUrl =
    usuario?.rol === "operador"
      ? "/operador/basculas"
      : "/supervisor/basculas";

  // ─── Cargar al montar ───
  async function cargar() {
    if (!id) return;
    setCargando(true);
    setError("");

    try {
      // 1. ¿Es virgen?
      const virgen = await obtenerBasculaVirgen(id);
      if (virgen) {
        setBascula(virgen);
        setModo("crear");
        setCargando(false);
        return;
      }

      // 2. ¿Es activa?
      const activa = await obtenerBascula(id);
      if (activa) {
        setBascula(activa);
        setModo("ver");
        setCargando(false);
        return;
      }

      // 3. No existe
      setError(
        `El QR ${id} no está registrado en el sistema. Genera primero los QRs desde el módulo de Básculas.`
      );
    } catch (e: any) {
      console.error(e);
      setError("Error al cargar la báscula: " + (e.message || "desconocido"));
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // ─── Después de guardar ───
  async function onGuardado() {
    await cargar();
  }

  // ─── Cancelar edición ───
  function onCancelarEdicion() {
    setModo("ver");
  }

  // ─── Volver a la lista ───
  function volver() {
    navigate(volverUrl);
  }

  // ═══════════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════════

  // Cargando
  if (cargando) {
    return (
      <div className="p-8 flex flex-col items-center justify-center min-h-[60vh] gap-3 text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin" />
        <p className="text-sm">Cargando báscula {id}...</p>
      </div>
    );
  }

  // Error (no existe)
  if (error || !bascula) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-2xl mx-auto">
        <button
          onClick={volver}
          className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-brand transition mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Regresar
        </button>

        <div className="bg-red-50 border border-red-200 rounded-2xl p-8 text-center">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-red-900 mb-2">
            QR no registrado
          </h1>
          <p className="text-sm text-red-700 max-w-md mx-auto">
            {error || `El ID ${id} no existe en el sistema.`}
          </p>
          <button
            onClick={cargar}
            className="mt-6 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-red-300 text-red-700 text-sm font-semibold hover:bg-red-100 transition"
          >
            <RefreshCw className="w-4 h-4" />
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════
  // MODO: CREAR (QR virgen → calibración)
  // ═══════════════════════════════════════════════════════════
  if (modo === "crear") {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-5">
        <div>
          <button
            onClick={volver}
            className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-brand transition mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Regresar
          </button>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-brand/10">
              <Package className="w-7 h-7 text-brand" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
                Calibrar báscula
              </h1>
              <p className="text-slate-500 mt-0.5 font-mono text-sm">{id}</p>
            </div>
          </div>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900">
            <p className="font-semibold mb-1">QR sin activar</p>
            <p className="text-amber-800">
              Al guardar, esta báscula quedará registrada con el ID{" "}
              <strong className="font-mono">{id}</strong>. Los campos marcados
              con <strong>*</strong> son obligatorios.
            </p>
          </div>
        </div>

        <FormularioCalibracion
          id={id!}
          modo="crear"
          basculaExistente={null}
          onGuardado={onGuardado}
        />
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════
  // MODO: EDITAR (báscula activa → editar)
  // ═══════════════════════════════════════════════════════════
  if (modo === "editar") {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-5">
        <div>
          <button
            onClick={onCancelarEdicion}
            className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-brand transition mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Cancelar edición
          </button>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
            Editar báscula
          </h1>
          <p className="text-slate-500 mt-0.5 font-mono text-sm">{id}</p>
        </div>

        <FormularioCalibracion
          id={id!}
          modo="editar"
          basculaExistente={bascula}
          onGuardado={onGuardado}
          onCancelar={onCancelarEdicion}
        />
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════
  // MODO: VER (báscula activa → ficha)
  // ═══════════════════════════════════════════════════════════
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-5">
      <div>
        <button
          onClick={volver}
          className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-brand transition mb-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Regresar
        </button>
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-brand/10">
            <Package className="w-7 h-7 text-brand" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
              {bascula.nombre}
            </h1>
            <p className="text-slate-500 mt-0.5 font-mono text-sm">
              {bascula.id}
            </p>
          </div>
        </div>
      </div>

      <FichaBascula
        bascula={bascula}
        onEditar={() => setModo("editar")}
        puedeEditar={puedeEditar}
      />
    </div>
  );
}