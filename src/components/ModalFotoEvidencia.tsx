import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  Camera,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  X,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { subirImagen, urlOptimizada } from "@/lib/cloudinary";
import { cn } from "@/lib/utils";

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  titulo: string;
  subtitulo: string;
  onConfirmar: (fotoUrl: string | null, motivo: string | null) => Promise<void>;
}

export function ModalFotoEvidencia({
  abierto,
  onCerrar,
  titulo,
  subtitulo,
  onConfirmar,
}: Props) {
  const camaraRef = useRef<HTMLInputElement>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [modoMotivo, setModoMotivo] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [progreso, setProgreso] = useState(0);

  function reset() {
    setFoto(null);
    setMotivo("");
    setModoMotivo(false);
    setSubiendo(false);
    setProcesando(false);
    setProgreso(0);
  }

  function handleCerrar() {
    if (procesando || subiendo) return;
    reset();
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

    setSubiendo(true);
    setProgreso(0);
    try {
      const r = await subirImagen(archivo, "tareas", setProgreso);
      setFoto(r.url);
      toast.success("Foto lista (" + Math.round(r.bytes / 1024) + " KB)");
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Error al subir");
    } finally {
      setSubiendo(false);
      setProgreso(0);
    }
  }

  async function confirmarConFoto() {
    if (!foto) return;
    setProcesando(true);
    try {
      await onConfirmar(foto, null);
      reset();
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
      await onConfirmar(null, motivo.trim());
      reset();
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
            {/* Preview */}
            {foto && !subiendo && (
              <div className="relative rounded-xl overflow-hidden border-2 border-green-200 bg-green-50">
                <img
                  src={urlOptimizada(foto, 800, 600)}
                  alt="Evidencia"
                  className="w-full h-56 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setFoto(null)}
                  className="absolute top-2 right-2 p-2 rounded-lg bg-white/90 hover:bg-white shadow"
                >
                  <X className="w-4 h-4 text-slate-700" />
                </button>
                <div className="absolute bottom-2 left-2 flex items-center gap-1.5 bg-green-600 text-white px-2 py-1 rounded-lg text-xs font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Lista para confirmar
                </div>
              </div>
            )}

            {/* Subiendo */}
            {subiendo && (
              <div className="rounded-xl border-2 border-dashed border-brand/40 bg-brand/5 p-8 text-center">
                <Loader2 className="w-10 h-10 text-brand animate-spin mx-auto mb-3" />
                <div className="text-sm font-bold text-brand">
                  Subiendo... {progreso}%
                </div>
                <div className="w-full h-2 bg-slate-200 rounded-full mt-4 overflow-hidden">
                  <div
                    className="h-full bg-brand transition-all"
                    style={{ width: progreso + "%" }}
                  />
                </div>
              </div>
            )}

            {/* Botón cámara */}
            {!foto && !subiendo && (
              <button
                type="button"
                onClick={() => camaraRef.current?.click()}
                className={cn(
                  "w-full flex flex-col items-center gap-3 py-10 rounded-2xl border-2 border-dashed",
                  "border-slate-300 hover:border-brand hover:bg-brand/5 transition group"
                )}
              >
                <div className="w-16 h-16 rounded-full bg-brand/10 flex items-center justify-center group-hover:bg-brand/20 transition">
                  <Camera className="w-8 h-8 text-brand" />
                </div>
                <div className="text-center">
                  <div className="font-bold text-slate-900">Tomar foto</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Se abrirá la cámara de tu dispositivo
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

            {/* Botones */}
            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={confirmarConFoto}
                disabled={!foto || procesando || subiendo}
                className={cn(
                  "w-full py-3 rounded-xl font-bold transition flex items-center justify-center gap-2",
                  foto
                    ? "bg-green-600 text-white hover:bg-green-700 shadow-lg shadow-green-600/20"
                    : "bg-slate-200 text-slate-400 cursor-not-allowed"
                )}
              >
                {procesando ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                Confirmar con foto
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
            {/* Modo motivo */}
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-800">
                Esta acción quedará registrada en el historial. Solo úsala si
                realmente no puedes tomar la foto.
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
                placeholder="Ej. La camara del celular no funciona, se me mojo el telefono, etc."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 resize-none"
              />
              <div className="text-xs text-slate-400 mt-1">
                {motivo.length} caracteres (min 5)
              </div>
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

