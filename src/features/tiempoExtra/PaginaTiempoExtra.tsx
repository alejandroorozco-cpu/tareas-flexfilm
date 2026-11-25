import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  Plus,
  Trash2,
  Loader2,
  Save,
  Eye,
  FileText,
  History,
} from "lucide-react";
import { generarHtmlTiempoExtra } from "@/lib/generarPdfTiempoExtra";
import { crearSolicitud } from "@/lib/tiempoExtra";
import type { BloqueTiempoExtra, TipoDia, Motivo } from "@/lib/tiempoExtra";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";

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
    message: "Explica por qué pudo haberse planeado",
    path: ["explicacion"],
  });

const tiempoExtraSchema = z.object({
  nombreCompleto: z.string().trim().min(2, "Falta el nombre del empleado"),
  noEmpleado: z.string().trim().min(1, "Falta el número de empleado"),
  departamento: z.string().trim().min(1, "Falta el departamento"),
  turno: z.string().trim().min(1, "Falta el turno"),
  puesto: z.string().trim().min(1, "Falta el puesto"),
  categoria: z.enum(["Sindicalizado", "No Sindicalizado"]),
  bloques: z.array(bloqueSchema).min(1, "Debe haber al menos un bloque"),
});

type TiempoExtraFormValues = z.infer<typeof tiempoExtraSchema>;

function calcularHorasEntre(inicio: string, fin: string): string {
  const [h1, m1] = inicio.split(":").map(Number);
  const [h2, m2] = fin.split(":").map(Number);
  if ([h1, m1, h2, m2].some((n) => Number.isNaN(n))) return "0.0";
  let mins = h2 * 60 + m2 - (h1 * 60 + m1);
  if (mins <= 0) mins += 24 * 60;
  return (mins / 60).toFixed(1);
}

function crearBloqueInicial(fecha?: string): BloqueTiempoExtra {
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

export function PaginaTiempoExtra() {
  const { usuario } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const historialUrl =
    usuario?.rol === "operador"
      ? "/operador/tiempo-extra/historial"
      : "/supervisor/tiempo-extra/historial";

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<TiempoExtraFormValues>({
    resolver: zodResolver(tiempoExtraSchema) as any,
    defaultValues: {
      nombreCompleto: usuario?.nombre ?? "",
      noEmpleado: usuario?.noEmpleado ?? "",
      departamento: usuario?.departamento ?? "ALMACEN",
      turno: usuario?.turno ?? "CENTRAL",
      puesto: usuario?.puesto ?? "Montacargas",
      categoria: (usuario?.categoria as "Sindicalizado" | "No Sindicalizado") ?? "Sindicalizado",
      bloques: [crearBloqueInicial()],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "bloques",
  });

  const formWatch = watch();
  const [previewHtml, setPreviewHtml] = useState<string>("");
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string>("");
  const [cargandoPreview, setCargandoPreview] = useState(false);

  useEffect(() => {
    const timeoutId = setTimeout(async () => {
      setCargandoPreview(true);
      try {
        const html = await generarHtmlTiempoExtra({
          nombreCompleto: formWatch.nombreCompleto || "",
          noEmpleado: formWatch.noEmpleado || "",
          departamento: formWatch.departamento || "",
          turno: formWatch.turno || "",
          puesto: formWatch.puesto || "",
          categoria: formWatch.categoria || "Sindicalizado",
          bloques: (formWatch.bloques || []) as BloqueTiempoExtra[],
        });
        setPreviewHtml(html);
        setPreviewBlobUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          const blob = new Blob([html], { type: "text/html" });
          return URL.createObjectURL(blob);
        });
      } catch (e) {
        console.error("Error generando preview:", e);
      } finally {
        setCargandoPreview(false);
      }
    }, 400);
    return () => clearTimeout(timeoutId);
  }, [formWatch]);

  function alCambiarHora(idx: number, campo: "horaInicio" | "horaFin", valor: string) {
    setValue(`bloques.${idx}.${campo}`, valor, { shouldValidate: true });
    const actual = formWatch.bloques?.[idx];
    const inicio = campo === "horaInicio" ? valor : actual?.horaInicio || "07:00";
    const fin = campo === "horaFin" ? valor : actual?.horaFin || "15:00";
    setValue(`bloques.${idx}.totalHoras`, calcularHorasEntre(inicio, fin), {
      shouldValidate: true,
    });
  }

  async function onGuardar(values: TiempoExtraFormValues) {
    if (!usuario) return;
    try {
      const folio = await crearSolicitud({
        ...values,
        bloques: values.bloques as BloqueTiempoExtra[],
        creadaPor: usuario.uid,
        creadaPorNombre: usuario.nombre,
      });
      queryClient.invalidateQueries({ queryKey: ["tiempo_extra_solicitudes"] });
      toast.success("Solicitud guardada con folio " + folio);
    } catch (e: any) {
      console.error(e);
      toast.error("Error al guardar: " + (e.message || "desconocido"));
    }
  }

  return (
    <form onSubmit={handleSubmit(onGuardar)} className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <FileText className="w-8 h-8 text-slate-400" />
            Tiempo Extra
          </h1>
          <p className="text-slate-500 mt-1">
            Solicitud de preaprobación · FLEX AMERICAS
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate(historialUrl)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-brand hover:bg-brand/5 hover:text-brand transition"
          >
            <History className="w-4 h-4" />
            Historial
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-green-300 hover:bg-green-50 hover:text-green-700 transition disabled:opacity-50"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Guardar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6">
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-4">
              Datos del empleado
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Nombre completo *
                </label>
                <input
                  {...register("nombreCompleto")}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
                />
                {errors.nombreCompleto && (
                  <p className="text-xs text-red-600 mt-1">{errors.nombreCompleto.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  No. Empleado *
                </label>
                <input
                  {...register("noEmpleado")}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
                />
                {errors.noEmpleado && (
                  <p className="text-xs text-red-600 mt-1">{errors.noEmpleado.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Departamento
                </label>
                <input
                  {...register("departamento")}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Turno
                </label>
                <input
                  {...register("turno")}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Puesto
                </label>
                <input
                  {...register("puesto")}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Categoria
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["Sindicalizado", "No Sindicalizado"] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setValue("categoria", cat)}
                      className={cn(
                        "px-3 py-2 rounded-lg border-2 text-sm font-semibold transition",
                        formWatch.categoria === cat
                          ? "border-brand bg-brand/5 text-brand"
                          : "border-slate-200 text-slate-600 hover:border-slate-300"
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {fields.map((field, idx) => {
            const bloque = formWatch.bloques?.[idx] || field;
            const errBloque = errors.bloques?.[idx];
            return (
              <div
                key={field.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 relative"
              >
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                    Bloque #{idx + 1}
                  </h2>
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
                      Fecha aplicacion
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
                      value={bloque.horaInicio}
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
                      value={bloque.horaFin}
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
                      Tipo de dia
                    </label>
                    <select
                      {...register(`bloques.${idx}.tipoDia`)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                    >
                      <option value={"Habil" as TipoDia}>Dia Habil</option>
                      <option value={"Sabado" as TipoDia}>Sabado</option>
                      <option value={"Domingo" as TipoDia}>Domingo</option>
                      <option value={"Festivo" as TipoDia}>Dia Festivo</option>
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
                            bloque.motivo === m
                              ? "border-brand bg-brand/5 text-brand"
                              : "border-slate-200 text-slate-600 hover:border-slate-300"
                          )}
                        >
                          {m === "Emergencia"
                            ? "Emergencia operativa"
                            : m === "Cierre"
                            ? "Cierre de produccion"
                            : "Auditoria / Cliente"}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      Descripcion detallada
                    </label>
                    <textarea
                      {...register(`bloques.${idx}.descripcion`)}
                      rows={2}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 resize-none"
                      placeholder="Describe el trabajo a realizar..."
                      style={{ minHeight: "60px" }}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      Pudo haberse planeado?
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setValue(`bloques.${idx}.pudoPlanearse`, false, { shouldValidate: true })
                        }
                        className={cn(
                          "px-3 py-2 rounded-lg border-2 text-sm font-semibold transition",
                          !bloque.pudoPlanearse
                            ? "border-brand bg-brand/5 text-brand"
                            : "border-slate-200 text-slate-600 hover:border-slate-300"
                        )}
                      >
                        No (emergencia)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setValue(`bloques.${idx}.pudoPlanearse`, true, { shouldValidate: true })
                        }
                        className={cn(
                          "px-3 py-2 rounded-lg border-2 text-sm font-semibold transition",
                          bloque.pudoPlanearse
                            ? "border-brand bg-brand/5 text-brand"
                            : "border-slate-200 text-slate-600 hover:border-slate-300"
                        )}
                      >
                        Si (explicar)
                      </button>
                    </div>
                  </div>
                  {bloque.pudoPlanearse && (
                    <div className="col-span-2">
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                        Explicacion *
                      </label>
                      <input
                        type="text"
                        {...register(`bloques.${idx}.explicacion`)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                        placeholder="Explica por que no se pudo planear"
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
            onClick={() =>
              append(crearBloqueInicial(formWatch.bloques?.[0]?.fechaAplicacion))
            }
            className="w-full py-3 rounded-2xl border-2 border-dashed border-slate-300 text-slate-500 font-semibold hover:border-brand hover:text-brand hover:bg-brand/5 transition flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Agregar otro bloque
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 flex items-center gap-2">
              <Eye className="w-4 h-4" />
              Vista previa
            </h2>
            {cargandoPreview && (
              <Loader2 className="w-4 h-4 animate-spin text-brand" />
            )}
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
            {previewHtml ? (
              <iframe
                title="Preview"
                src={previewBlobUrl}
                className="w-full"
                style={{ height: "900px", border: 0 }}
              />
            ) : (
              <div className="p-8 text-center text-slate-400 text-sm">
                Cargando preview...
              </div>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}