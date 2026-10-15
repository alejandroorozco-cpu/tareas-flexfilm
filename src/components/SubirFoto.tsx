import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  Upload,
  Camera,
  Loader2,
  Image as ImageIcon,
  Trash2,
} from "lucide-react";
import { subirImagen, urlOptimizada } from "@/lib/cloudinary";
import { cn } from "@/lib/utils";

interface Props {
  valor: string | null;
  onChange: (url: string | null) => void;
  carpeta?: string;
  label?: string;
}

export function SubirFoto({
  valor,
  onChange,
  carpeta = "montacargas",
  label = "Foto adjunta",
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const camaraRef = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [progreso, setProgreso] = useState(0);

  async function handleArchivo(archivo: File) {
    if (!archivo.type.startsWith("image/")) {
      toast.error("Solo se permiten imagenes");
      return;
    }
    if (archivo.size > 20 * 1024 * 1024) {
      toast.error("Imagen muy grande (maximo 20MB)");
      return;
    }

    setSubiendo(true);
    setProgreso(0);
    try {
      const r = await subirImagen(archivo, carpeta, setProgreso);
      onChange(r.url);
      toast.success("Foto subida (" + Math.round(r.bytes / 1024) + " KB)");
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Error al subir");
    } finally {
      setSubiendo(false);
      setProgreso(0);
    }
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) handleArchivo(f);
    e.target.value = "";
  }

  return (
    <div>
      <label className="block text-sm font-semibold text-slate-700 mb-1.5">
        {label} <span className="text-slate-400 font-normal">(opcional)</span>
      </label>

      {valor && !subiendo && (
        <div className="relative rounded-xl overflow-hidden border border-slate-200 group">
          <img
            src={urlOptimizada(valor, 800, 600)}
            alt="Foto adjunta"
            className="w-full h-48 object-cover"
          />
          <div className="absolute top-2 right-2 flex gap-1">
            <button
              type="button"
              onClick={() => window.open(valor, "_blank")}
              className="p-1.5 rounded-lg bg-white/90 hover:bg-white text-slate-700 shadow-sm"
              title="Ver original"
            >
              <ImageIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onChange(null)}
              className="p-1.5 rounded-lg bg-white/90 hover:bg-red-500 hover:text-white text-red-500 shadow-sm transition"
              title="Quitar foto"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {subiendo && (
        <div className="rounded-xl border-2 border-dashed border-brand/40 bg-brand/5 p-6 text-center">
          <Loader2 className="w-8 h-8 text-brand animate-spin mx-auto mb-2" />
          <div className="text-sm font-semibold text-brand">
            Subiendo... {progreso}%
          </div>
          <div className="w-full h-1.5 bg-slate-200 rounded-full mt-3 overflow-hidden">
            <div
              className="h-full bg-brand transition-all"
              style={{ width: progreso + "%" }}
            />
          </div>
        </div>
      )}

      {!valor && !subiendo && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className={cn(
              "flex flex-col items-center gap-1.5 py-4 rounded-xl border-2 border-dashed border-slate-300",
              "hover:border-brand hover:bg-brand/5 transition group"
            )}
          >
            <Upload className="w-5 h-5 text-slate-400 group-hover:text-brand" />
            <span className="text-xs font-semibold text-slate-600 group-hover:text-brand">
              Subir archivo
            </span>
          </button>

          <button
            type="button"
            onClick={() => camaraRef.current?.click()}
            className={cn(
              "flex flex-col items-center gap-1.5 py-4 rounded-xl border-2 border-dashed border-slate-300",
              "hover:border-brand hover:bg-brand/5 transition group"
            )}
          >
            <Camera className="w-5 h-5 text-slate-400 group-hover:text-brand" />
            <span className="text-xs font-semibold text-slate-600 group-hover:text-brand">
              Tomar foto
            </span>
          </button>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleInputChange}
        className="hidden"
      />
      <input
        ref={camaraRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleInputChange}
        className="hidden"
      />
    </div>
  );
}
