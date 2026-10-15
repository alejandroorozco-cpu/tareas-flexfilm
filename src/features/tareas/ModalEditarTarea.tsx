import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Save, UserCog } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { editarTarea } from "@/lib/editarTarea";
import { cn } from "@/lib/utils";
import { textoLegibleSobre } from "@/lib/colores";
import type { Tarea, Usuario } from "@/types";

const schema = z.object({
  titulo: z.string().min(3, "Minimo 3 caracteres"),
  descripcion: z.string(),
  montacargas: z.string().min(1, "Obligatorio"),
  asignadoA: z.string(),
});

type FormData = z.infer<typeof schema>;

interface Props {
  tarea: Tarea | null;
  usuarios: Record<string, Usuario>;
  uidActual: string;
  onCerrar: () => void;
}

export function ModalEditarTarea({ tarea, usuarios, uidActual, onCerrar }: Props) {
  const [enviando, setEnviando] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    values: tarea
      ? {
          titulo: tarea.titulo,
          descripcion: tarea.descripcion,
          montacargas: tarea.montacargas,
          asignadoA: tarea.asignadoA,
        }
      : undefined,
  });

  if (!tarea) return null;

  const operadorSeleccionado = watch("asignadoA");
  const puedeReasignar = tarea.asignadoPor === uidActual;

  const operadores = Object.values(usuarios).filter(
    (u) =>
      u.rol === "operador" &&
      u.estatus === "activo" &&
      u.montacargasAsignado
  );

  async function onSubmit(data: FormData) {
    setEnviando(true);
    try {
      const reasignado = data.asignadoA !== tarea!.asignadoA;
      const nuevoOperador = reasignado ? usuarios[data.asignadoA] : null;

      if (reasignado && !nuevoOperador) {
        toast.error("Operador no valido");
        setEnviando(false);
        return;
      }

      await editarTarea(tarea!.numero, {
        titulo: data.titulo,
        descripcion: data.descripcion,
        montacargas: nuevoOperador
          ? nuevoOperador.montacargasAsignado ?? data.montacargas
          : data.montacargas,
        asignadoA: reasignado ? data.asignadoA : undefined,
        colorTarjeta: nuevoOperador
          ? nuevoOperador.colorTarjeta
          : undefined,
      });

      toast.success("Tarea actualizada");
      onCerrar();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Error al guardar");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      abierto={!!tarea}
      onCerrar={onCerrar}
      titulo={"Editar " + tarea.numero}
      subtitulo="Corrige errores de la tarea"
      ancho="md"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4">
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Titulo
          </label>
          <input
            type="text"
            {...register("titulo")}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
          />
          {errors.titulo && (
            <p className="text-red-500 text-xs mt-1">
              {errors.titulo.message}
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Descripcion
          </label>
          <textarea
            rows={3}
            {...register("descripcion")}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 resize-none"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Montacargas
          </label>
          <input
            type="text"
            {...register("montacargas")}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 font-mono"
          />
          {errors.montacargas && (
            <p className="text-red-500 text-xs mt-1">
              {errors.montacargas.message}
            </p>
          )}
        </div>

        {puedeReasignar && (
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <UserCog className="w-4 h-4" />
              Reasignar a
            </label>
            <select
              value={operadorSeleccionado}
              onChange={(e) =>
                setValue("asignadoA", e.target.value)
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
            >
              {operadores.map((op) => (
                <option key={op.uid} value={op.uid}>
                  {op.nombre} {op.noEmpleado ? "· #" + op.noEmpleado : ""}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-400 mt-1">
              Solo el supervisor que creo la tarea puede reasignarla
            </p>
          </div>
        )}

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
              <Save className="w-4 h-4" />
            )}
            Guardar
          </button>
        </div>
      </form>
    </Modal>
  );
}
