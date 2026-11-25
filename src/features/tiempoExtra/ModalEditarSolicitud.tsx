import { useEffect } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { X, Save, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type {
  SolicitudTiempoExtra,
  BloqueTiempoExtra,
  TipoDia,
  Motivo,
} from "@/lib/tiempoExtra";
import { actualizarSolicitud } from "@/lib/tiempoExtra";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";

interface Props {
  solicitud: SolicitudTiempoExtra | null;
  onClose: () => void;
  onSaved: () => void;
}

const bloqueSchema = z
  .object({
    fechaAplicacion: z.string().min(1, "Fecha requerida"),
    horaInicio: z.string().min(1, "Hora inicio requerida"),
    horaFin: z.string().min(1, "Hora fin requerida"),
    totalHoras: z.string().min(1, "Total de horas requerido"),
    tipoDia: z.enum(["Habil", "Sabado", "Domingo", "Festivo"]),
    motivo: z.enum(["Emergencia", "Cierre", "Auditoria"]),
    descripcion: z.string().default(""),
    pudoPlanearse: z.boolean().default(false),
    explicacion: z.string().default(""),
  })
  .refine((b) => !b.pudoPlanearse || b.explicacion.trim().length > 0, {
    message: "Indica por qué pudo planearse",
    path: ["explicacion"],
  });

const editarSchema = z.object({
  bloques: z.array(bloqueSchema).min(1, "Debe haber al menos un bloque"),
});

type EditarFormValues = z.infer<typeof editarSchema>;

function calcularHorasEntre(inicio: string, fin: string): string {
  const [h1, m1] = inicio.split(":").map(Number);
  const [h2, m2] = fin.split(":").map(Number);
  if ([h1, m1, h2, m2].some((n) => Number.isNaN(n))) return "0.0";
  let mins = h2 * 60 + m2 - (h1 * 60 + m1);
  if (mins <= 0) mins += 24 * 60;
  return (mins / 60).toFixed(1);
}

function bloqueVacio(fecha?: string): BloqueTiempoExtra {
  return {
    fechaAplicacion: fecha || new Date().toISOString().split("T")[0],
    horaInicio: "07:00",
    horaFin: "15:00",
    totalHoras: "8.0",
    tipoDia: "Habil",
    motivo: "Emergencia",
    descripcion: "",
    pudoPlanearse: false,
    explicacion: "",
  };
}

export function ModalEditarSolicitud({ solicitud, onClose, onSaved }: Props) {
  const { usuario } = useAuthStore();

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EditarFormValues>({
    resolver: zodResolver(editarSchema) as any,
    defaultValues: {
      bloques: [bloqueVacio()],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "bloques",
  });

  useEffect(() => {
    if (solicitud) {
      reset({
        bloques:
          solicitud.bloques && solicitud.bloques.length > 0
            ? solicitud.bloques
            : [bloqueVacio()],
      });
    }
  }, [solicitud, reset]);

  if (!solicitud) return null;

  const bloquesWatch = watch("bloques");

  function alCambiarHora(idx: number, campo: "horaInicio" | "horaFin", valor: string) {
    setValue(`bloques.${idx}.${campo}`, valor, { shouldValidate: true });
    const actual = bloquesWatch[idx];
    const inicio = campo === "horaInicio" ? valor : actual?.horaInicio || "07:00";
    const fin = campo === "horaFin" ? valor : actual?.horaFin || "15:00";
    setValue(`bloques.${idx}.totalHoras`, calcularHorasEntre(inicio, fin), {
      shouldValidate: true,
    });
  }

  async function onSubmit(values: EditarFormValues) {
    if (!usuario) return;
    try {
      await actualizarSolicitud(
        solicitud!.folio,
        { bloques: values.bloques as BloqueTiempoExtra[] },
        { uid: usuario.uid, nombre: usuario.nombre }
      );
      toast.success("Bloques actualizados");
      onSaved();
      onClose();
    } catch (e: any) {
      console.error(e);
      toast.error("Error al guardar: " + (e.message || "desconocido"));
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl my-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Editar · {solicitud.folio}
            </h2>
            <p className="text-xs text-slate-500">
              Ediciones previas: {solicitud.ediciones ?? 0}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)}>
          <div className="p-5 space-y-5 max-h-[70vh] overflow-y-auto">
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Datos del empleado
                </h3>
                <span className="text-xs text-slate-400 italic">Solo lectura</span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <div className="col-span-2">
                  <span className="text-xs font-semibold text-slate-500">Nombre completo:</span>
                  <p className="text-slate-900 font-medium">{solicitud.nombreCompleto}</p>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500">No. Empleado:</span>
                  <p className="text-slate-900">{solicitud.noEmpleado}</p>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500">Departamento:</span>
                  <p className="text-slate-900">{solicitud.departamento}</p>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500">Turno:</span>
                  <p className="text-slate-900">{solicitud.turno}</p>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500">Puesto:</span>
                  <p className="text-slate-900">{solicitud.puesto}</p>
                </div>
                <div className="col-span-2">
                  <span className="text-xs font-semibold text-slate-500">Categoría:</span>
                  <p className="text-slate-900">{solicitud.categoria}</p>
                </div>
              </div>
            </div>

            {fields.map((field, idx) => {
              const b = bloquesWatch[idx] || field;
              const errBloque = errors.bloques?.[idx];
              return (
                <div key={field.id} className="border border-slate-200 rounded-xl p-4 relative">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Bloque #{idx + 1}
                    </h3>
                    {fields.length > 1 && (
                      <button
                        type="button"
                        onClick={() => remove(idx)}
                        className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                        Fecha aplicación
                      </label>
                      <input
                        type="date"
                        {...register(`bloques.${idx}.fechaAplicacion`)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                      />
                    </div>
                    <div />
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                        Hora inicio
                      </label>
                      <input
                        type="time"
                        value={b.horaInicio}
                        onChange={(e) => alCambiarHora(idx, "horaInicio", e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                        Hora fin
                      </label>
                      <input
                        type="time"
                        value={b.horaFin}
                        onChange={(e) => alCambiarHora(idx, "horaFin", e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                        Total horas
                      </label>
                      <input
                        {...register(`bloques.${idx}.totalHoras`)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                        Tipo día
                      </label>
                      <select
                        {...register(`bloques.${idx}.tipoDia`)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                      >
                        <option value={"Habil" as TipoDia}>Día Habil</option>
                        <option value={"Sabado" as TipoDia}>Sábado</option>
                        <option value={"Domingo" as TipoDia}>Domingo</option>
                        <option value={"Festivo" as TipoDia}>Día Festivo</option>
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                        Motivo
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(["Emergencia", "Cierre", "Auditoria"] as Motivo[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setValue(`bloques.${idx}.motivo`, m)}
                            className={cn(
                              "px-3 py-2 rounded-lg border-2 text-xs font-semibold transition",
                              b.motivo === m
                                ? "border-brand bg-brand/5 text-brand"
                                : "border-slate-200 text-slate-600 hover:border-slate-300"
                            )}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                        Descripción detallada
                      </label>
                      <textarea
                        rows={2}
                        {...register(`bloques.${idx}.descripcion`)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 resize-none"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                        ¿Pudo haberse planeado?
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setValue(`bloques.${idx}.pudoPlanearse`, false, { shouldValidate: true })
                          }
                          className={cn(
                            "px-3 py-2 rounded-lg border-2 text-sm font-semibold transition",
                            !b.pudoPlanearse
                              ? "border-brand bg-brand/5 text-brand"
                              : "border-slate-200 text-slate-600 hover:border-slate-300"
                          )}
                        >
                          No
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setValue(`bloques.${idx}.pudoPlanearse`, true, { shouldValidate: true })
                          }
                          className={cn(
                            "px-3 py-2 rounded-lg border-2 text-sm font-semibold transition",
                            b.pudoPlanearse
                              ? "border-brand bg-brand/5 text-brand"
                              : "border-slate-200 text-slate-600 hover:border-slate-300"
                          )}
                        >
                          Sí
                        </button>
                      </div>
                    </div>
                    {b.pudoPlanearse && (
                      <div className="col-span-2">
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                          Explicación *
                        </label>
                        <input
                          type="text"
                          {...register(`bloques.${idx}.explicacion`)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                        />
                        {errBloque?.explicacion && (
                          <p className="text-xs text-red-600 mt-1">
                            {errBloque.explicacion.message}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => append(bloqueVacio(bloquesWatch[0]?.fechaAplicacion))}
              className="w-full py-3 rounded-xl border-2 border-dashed border-slate-300 text-slate-500 font-semibold hover:border-brand hover:text-brand hover:bg-brand/5 transition flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Agregar otro bloque
            </button>
          </div>

          <div className="flex items-center justify-end gap-2 p-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-slate-300 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Guardar cambios
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}