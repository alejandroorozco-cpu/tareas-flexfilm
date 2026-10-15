import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Plus } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { crearTarea } from "@/lib/firestore";
import { useAuthStore } from "@/store/authStore";
import type { TipoTarea } from "@/types";

const schema = z.object({
  titulo: z.string().min(3, "Minimo 3 caracteres"),
  descripcion: z.string(),
});

type FormData = z.infer<typeof schema>;

interface Props {
  abierto: boolean;
  onCerrar: () => void;
}

export function ModalAutoasignar({ abierto, onCerrar }: Props) {
  const { usuario } = useAuthStore();
  const [enviando, setEnviando] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { titulo: "", descripcion: "" },
  });

  async function onSubmit(data: FormData) {
    if (!usuario) return;

    if (usuario.estatus === "comida") {
      toast.error("No puedes autoasignarte tareas mientras comes");
      return;
    }

    // Determinar tipo y montacargas segun rol
    const esSupervisor =
      usuario.rol === "supervisor" || usuario.rol === "admin";

    if (esSupervisor) {
      // Supervisores y admins no manejan montacargas
      await crearTareaConTipo(data, "supervisor", "SUPERVISOR");
    } else {
      // Operadores deben tener montacargas
      if (!usuario.montacargasAsignado) {
        toast.error("Primero asigna tu montacargas en el panel");
        return;
      }
      await crearTareaConTipo(
        data,
        "montacargas",
        usuario.montacargasAsignado
      );
    }
  }

  async function crearTareaConTipo(
    data: FormData,
    tipo: TipoTarea,
    montacargas: string
  ) {
    if (!usuario) return;
    setEnviando(true);
    try {
      const numero = await crearTarea({
        titulo: data.titulo,
        descripcion: data.descripcion || "",
        tipo,
        asignadoA: usuario.uid,
        asignadoPor: usuario.uid,
        montacargas,
        colorTarjeta: usuario.colorTarjeta,
        autoasignada: true,
      });
      toast.success("Tarea " + numero + " autoasignada");
      reset();
      onCerrar();
    } catch (e) {
      console.error(e);
      toast.error("Error al crear tarea");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Autoasignarme tarea"
      subtitulo="Crea una tarea rapida para ti"
      ancho="md"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4">
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Que vas a hacer?
          </label>
          <input
            type="text"
            placeholder="Ej. Limpiar pasillo 5"
            {...register("titulo")}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
          />
          {errors.titulo && (
            <p className="text-red-500 text-xs mt-1">{errors.titulo.message}</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Detalles <span className="text-slate-400 font-normal">(opcional)</span>
          </label>
          <textarea
            rows={3}
            placeholder="Describe brevemente..."
            {...register("descripcion")}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 resize-none"
          />
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-700">
          Se asignara a ti mismo ({usuario?.nombre}) con montacargas{" "}
          <span className="font-mono font-bold">
            {usuario?.rol === "operador"
              ? usuario?.montacargasAsignado || "SIN ASIGNAR"
              : "SUPERVISOR"}
          </span>
        </div>

        <div className="flex gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onCerrar}
            disabled={enviando}
            className="flex-1 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={enviando}
            className="flex-1 py-2.5 rounded-lg bg-brand text-white font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {enviando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            Crear
          </button>
        </div>
      </form>
    </Modal>
  );
}
