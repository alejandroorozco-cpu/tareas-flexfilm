import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Camera,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  X,
  Plus,
  Image as ImageIcon,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { subirImagen, urlOptimizada } from "@/lib/cloudinary";
import { cn } from "@/lib/utils";

const MAX_FOTOS = 4;

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  titulo: string;
  subtitulo: string;
  onConfirmar: (fotos: string[], motivo: string | null) => Promise<void>;
}

export function ModalFotoEvidenciaFin({
  abierto,
  onCerrar,
  titulo,
  subtitulo,
  onConfirmar,
}: Props) {
  const camaraRef = useRef<HTMLInputElement>(null);
  const [fotos, setFotos] = useState<string[]>([]);
  const [motivo, setMotivo] = useState("");
  const [modoMotivo, setModoMotivo] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [progreso, setProgreso] = useState(0);

  // Resetear al cerrar
  useEffect(() => {
    if (!abierto) {
      setFotos([]);
      setMotivo("");
      setModoMotivo(false);
      setSubiendo(false);
      setProcesando(false);
      setProgreso(0);
    }
  }, [abierto]);

  function handleCerrar() {
    if (procesando || subiendo) return;
    setFotos([]);
    setMotivo("");
    setModoMotivo(false);
    onCerrar();
  }

  async function handleArchivo(archivo: File) {
    if (!archivo.type.startsWith("image/")) {
      toast.error("Solo imagenes");
      return;
    }
    if (archivo.size > 20 * 1024 * 1024) {
      toast.error("Imagen muy grande (max 20MB)");
      return;
    }
    if (fotos.length >= MAX_FOTOS) {
      toast.error("Ya tienes " + MAX_FOTOS + " fotos (maximo)");
      return;
    }

    setSubiendo(true);
    setProgreso(0);
    try {
      const r = await subirImagen(archivo, "tareas", setProgreso);
      setFotos((prev) => [...prev, r.url]);
      toast.success("Foto " + (fotos.length + 1) + " lista");
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Error al subir");
    } finally {
      setSubiendo(false);
      setProgreso(0);
    }
  }

  function eliminarFoto(idx: number) {
    setFotos((prev) => prev.filter((_, i) => i !== idx));
  }

  async function confirmarConFotos() {
    if (fotos.length === 0) return;
    setProcesando(true);
    try {
      await onConfirmar(fotos, null);
      setFotos([]);
      setMotivo("");
      onCerrar();
    } catch (e) {
      console.error(e);
      toast.error("Error al guardar");
    } finally {
      setProcesando(false);
    }
  }

  async function confirmarSinFoto() {
    if (motivo.trim().length < 5) {
      toast.error("Escribe un motivo (min 5 caracteres)");
      return;
    }
    setProcesando(true);
    try {
      await onConfirmar([], motivo.trim());
      setFotos([]);
      setMotivo("");
      onCerrar();
    } catch (e) {
      console.error(e);
      toast.error("Error al guardar");
    } finally {
      setProcesando(false);
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={handleCerrar}
      titulo={titulo}
      subtitulo={subtitulo}
      ancho="md"
    >
      <div className="p-6 space-y-4">
        {!modoMotivo ? (
          <>
            {fotos.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {fotos.map((f, idx) => (
                  <div
                    key={idx}
                    className="relative rounded-xl overflow-hidden border-2 border-green-200 bg-green-50"
                  >
                    <img
                      src={urlOptimizada(f, 400, 300)}
                      alt={"Foto " + (idx + 1)}
                      className="w-full h-32 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => eliminarFoto(idx)}
                      className="absolute top-1 right-1 p-1 rounded-lg bg-white/90 hover:bg-red-500 hover:text-white text-red-500 shadow"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <div className="absolute bottom-1 left-1 bg-green-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                      #{idx + 1}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {subiendo && (
              <div className="rounded-xl border-2 border-dashed border-brand/40 bg-brand/5 p-6 text-center">
                <Loader2 className="w-8 h-8 text-brand animate-spin mx-auto mb-2" />
                <div className="text-sm font-bold text-brand">
                  Subiendo... {progreso}%
                </div>
                <div className="w-full h-2 bg-slate-200 rounded-full mt-3 overflow-hidden">
                  <div
                    className="h-full bg-brand transition-all"
                    style={{ width: progreso + "%" }}
                  />
                </div>
              </div>
            )}

            {!subiendo && fotos.length < MAX_FOTOS && (
              <button
                type="button"
                onClick={() => camaraRef.current?.click()}
                className={cn(
                  "w-full flex flex-col items-center gap-2 py-6 rounded-2xl border-2 border-dashed",
                  "border-slate-300 hover:border-brand hover:bg-brand/5 transition group"
                )}
              >
                <div className="w-14 h-14 rounded-full bg-brand/10 flex items-center justify-center group-hover:bg-brand/20 transition">
                  {fotos.length === 0 ? (
                    <Camera className="w-7 h-7 text-brand" />
                  ) : (
                    <Plus className="w-7 h-7 text-brand" />
                  )}
                </div>
                <div className="text-center">
                  <div className="font-bold text-slate-900">
                    {fotos.length === 0
                      ? "Tomar primera foto"
                      : "Agregar otra foto"}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {fotos.length} de {MAX_FOTOS} fotos
                  </div>
                </div>
              </button>
            )}

            <input
              ref={camaraRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleArchivo(f);
                e.target.value = "";
              }}
              className="hidden"
            />

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={confirmarConFotos}
                disabled={fotos.length === 0 || procesando || subiendo}
                className={cn(
                  "w-full py-3 rounded-xl font-bold transition flex items-center justify-center gap-2",
                  fotos.length > 0
                    ? "bg-green-600 text-white hover:bg-green-700 shadow-lg shadow-green-600/20"
                    : "bg-slate-200 text-slate-400 cursor-not-allowed"
                )}
              >
                {procesando ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                Confirmar con {fotos.length} foto
                {fotos.length !== 1 ? "s" : ""}
              </button>

              <button
                type="button"
                onClick={() => setModoMotivo(true)}
                className="text-xs text-slate-500 hover:text-amber-600 underline"
              >
                No puedo tomar foto, escribir motivo
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-800">
                Esta accion quedara registrada en el historial.
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Motivo por el que no hay foto
              </label>
              <textarea
                rows={4}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ej. La camara no funciona..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 resize-none"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModoMotivo(false)}
                disabled={procesando}
                className="flex-1 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition disabled:opacity-50"
              >
                Volver
              </button>
              <button
                type="button"
                onClick={confirmarSinFoto}
                disabled={motivo.trim().length < 5 || procesando}
                className={cn(
                  "flex-1 py-2.5 rounded-lg font-semibold transition flex items-center justify-center gap-2",
                  motivo.trim().length >= 5
                    ? "bg-amber-500 text-white hover:bg-amber-600"
                    : "bg-slate-200 text-slate-400 cursor-not-allowed"
                )}
              >
                {procesando ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <AlertTriangle className="w-4 h-4" />
                )}
                Confirmar sin foto
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
