import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, AlertTriangle } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { SubirFoto } from "@/components/SubirFoto";
import { crearIncidencia } from "@/lib/firestore";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import type { GravedadIncidencia, Tarea } from "@/types";

const schema = z.object({
  titulo: z.string().min(3, "Minimo 3 caracteres"),
  descripcion: z.string().min(5, "Cuentanos un poco mas"),
  gravedad: z.enum(["baja", "media", "alta"]),
  tareaRelacionada: z.string(),
});

type FormData = z.infer<typeof schema>;

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  tareasActivas: Tarea[];
}

const gravedades: {
  value: GravedadIncidencia;
  label: string;
  color: string;
}[] = [
  { value: "baja", label: "Baja", color: "text-green-700 bg-green-50 border-green-200" },
  { value: "media", label: "Media", color: "text-amber-700 bg-amber-50 border-amber-200" },
  { value: "alta", label: "Alta", color: "text-red-700 bg-red-50 border-red-200" },
];

export function ModalCrearIncidencia({ abierto, onCerrar, tareasActivas }: Props) {
  const { usuario } = useAuthStore();
  const [enviando, setEnviando] = useState(false);
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      titulo: "",
      descripcion: "",
      gravedad: "media",
      tareaRelacionada: "",
    },
  });

  const gravedadSeleccionada = watch("gravedad");

  async function onSubmit(data: FormData) {
    if (!usuario) return;
    setEnviando(true);
    try {
      const numero = await crearIncidencia({
        titulo: data.titulo,
        descripcion: data.descripcion,
        gravedad: data.gravedad,
        fotoUrl: fotoUrl,
        tareaRelacionada: data.tareaRelacionada || null,
        reportadaPor: usuario.uid,
      });
      toast.success("Incidencia " + numero + " reportada");
      reset();
      setFotoUrl(null);
      onCerrar();
    } catch (e) {
      console.error(e);
      toast.error("Error al reportar incidencia");
    } finally {
      setEnviando(false);
    }
  }

  function handleCerrar() {
    if (enviando) return;
    reset();
    setFotoUrl(null);
    onCerrar();
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={handleCerrar}
      titulo="Reportar incidencia"
      subtitulo="Registra un problema o anomalia"
      ancho="lg"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-5">
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Titulo
          </label>
          <input
            type="text"
            placeholder="Ej. Montacargas hace ruido extrano"
            {...register("titulo")}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
          />
          {errors.titulo && (
            <p className="text-red-500 text-xs mt-1">{errors.titulo.message}</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Descripcion
          </label>
          <textarea
            rows={4}
            placeholder="Que paso? Donde? Cuando?"
            {...register("descripcion")}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 resize-none"
          />
          {errors.descripcion && (
            <p className="text-red-500 text-xs mt-1">
              {errors.descripcion.message}
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Gravedad
          </label>
          <div className="grid grid-cols-3 gap-2">
            {gravedades.map((g) => (
              <button
                type="button"
                key={g.value}
                onClick={() => setValue("gravedad", g.value)}
                className={cn(
                  "px-3 py-2.5 rounded-lg border-2 text-sm font-semibold transition-all",
                  gravedadSeleccionada === g.value
                    ? cn("border-current", g.color)
                    : "border-slate-200 text-slate-600 hover:border-slate-300"
                )}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Tarea relacionada <span className="text-slate-400 font-normal">(opcional)</span>
          </label>
          <select
            {...register("tareaRelacionada")}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 bg-white"
          >
            <option value="">- Ninguna -</option>
            {tareasActivas.map((t) => (
              <option key={t.numero} value={t.numero}>
                {t.numero} - {t.titulo}
              </option>
            ))}
          </select>
        </div>

        {/* Subir foto */}
        <SubirFoto
          valor={fotoUrl}
          onChange={setFotoUrl}
          carpeta="incidencias"
          label="Foto de evidencia"
        />

        <div className="flex gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleCerrar}
            disabled={enviando}
            className="flex-1 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={enviando}
            className="flex-1 py-2.5 rounded-lg bg-amber-500 text-white font-semibold shadow-lg shadow-amber-500/20 hover:bg-amber-600 transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {enviando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <AlertTriangle className="w-4 h-4" />
            )}
            Reportar
          </button>
        </div>
      </form>
    </Modal>
  );
}
