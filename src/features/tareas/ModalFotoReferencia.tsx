import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  Camera,
  Loader2,
  X,
  Plus,
  Image as ImageIcon,
} from "lucide-react";
import { subirImagen, urlOptimizada } from "@/lib/cloudinary";
import { cn } from "@/lib/utils";

const MAX_FOTOS = 4;

interface Props {
  fotos: string[];
  onChange: (fotos: string[]) => void;
  label?: string;
}

export function ModalFotoReferencia({
  fotos,
  onChange,
  label = "Fotos de referencia",
}: Props) {
  const camaraRef = useRef<HTMLInputElement>(null);
  const galeriaRef = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [progreso, setProgreso] = useState(0);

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
      toast.error("Maximo " + MAX_FOTOS + " fotos");
      return;
    }

    setSubiendo(true);
    setProgreso(0);
    try {
      const r = await subirImagen(archivo, "tareas/referencias", setProgreso);
      onChange([...fotos, r.url]);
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
    onChange(fotos.filter((_, i) => i !== idx));
  }

  return (
    <div>
      <label className="block text-sm font-semibold text-slate-700 mb-1.5">
        {label} <span className="text-slate-400 font-normal">(opcional, max {MAX_FOTOS})</span>
      </label>

      {/* Grid de fotos */}
      {fotos.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
          {fotos.map((f, idx) => (
            <div
              key={idx}
              className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-50 group"
            >
              <img
                src={urlOptimizada(f, 300, 200)}
                alt={"Ref " + (idx + 1)}
                className="w-full h-20 object-cover"
              />
              <button
                type="button"
                onClick={() => eliminarFoto(idx)}
                className="absolute top-1 right-1 p-1 rounded-lg bg-white/90 hover:bg-red-500 hover:text-white text-red-500 shadow"
              >
                <X className="w-3 h-3" />
              </button>
              <div className="absolute bottom-1 left-1 bg-brand text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                #{idx + 1}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Subiendo */}
      {subiendo && (
        <div className="rounded-lg border-2 border-dashed border-brand/40 bg-brand/5 p-4 text-center mb-2">
          <Loader2 className="w-6 h-6 text-brand animate-spin mx-auto mb-1" />
          <div className="text-xs font-bold text-brand">
            Subiendo... {progreso}%
          </div>
          <div className="w-full h-1.5 bg-slate-200 rounded-full mt-2 overflow-hidden">
            <div
              className="h-full bg-brand transition-all"
              style={{ width: progreso + "%" }}
            />
          </div>
        </div>
      )}

      {/* Botones */}
      {!subiendo && fotos.length < MAX_FOTOS && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => camaraRef.current?.click()}
            className={cn(
              "flex items-center justify-center gap-2 py-2.5 rounded-lg border-2 border-dashed border-slate-300",
              "hover:border-brand hover:bg-brand/5 transition group"
            )}
          >
            <Camera className="w-4 h-4 text-slate-400 group-hover:text-brand" />
            <span className="text-xs font-semibold text-slate-600 group-hover:text-brand">
              Tomar foto
            </span>
          </button>
          <button
            type="button"
            onClick={() => galeriaRef.current?.click()}
            className={cn(
              "flex items-center justify-center gap-2 py-2.5 rounded-lg border-2 border-dashed border-slate-300",
              "hover:border-brand hover:bg-brand/5 transition group"
            )}
          >
            <ImageIcon className="w-4 h-4 text-slate-400 group-hover:text-brand" />
            <span className="text-xs font-semibold text-slate-600 group-hover:text-brand">
              Galería
            </span>
          </button>
        </div>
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
      <input
        ref={galeriaRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleArchivo(f);
          e.target.value = "";
        }}
        className="hidden"
      />
    </div>
  );
}
