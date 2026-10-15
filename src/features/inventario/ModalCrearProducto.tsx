import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, PackagePlus } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { SelectConNuevo } from "@/components/SelectConNuevo";
import { crearProducto } from "@/lib/inventario";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import { useCatalogos } from "@/hooks/useCatalogos";
import type { UnidadMedida } from "@/types";

const schema = z.object({
  linea: z.string().min(1, "Selecciona una linea"),
  descripcion: z.string().min(2, "Minimo 2 caracteres"),
  unidadMedida: z.enum(["kg", "unidad"]),
  cantidadInicial: z.string().min(1, "Obligatorio"),
});

type FormData = z.infer<typeof schema>;

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  onCreado?: () => void;
}

export function ModalCrearProducto({ abierto, onCerrar, onCreado }: Props) {
  const { usuario } = useAuthStore();
  const { catalogos } = useCatalogos();
  const [enviando, setEnviando] = useState(false);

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
      linea: "",
      descripcion: "",
      unidadMedida: "kg",
      cantidadInicial: "",
    },
  });

  const lineaSeleccionada = watch("linea");
  const unidadSeleccionada = watch("unidadMedida");

  async function onSubmit(data: FormData) {
    if (!usuario) return;
    if (!usuario.montacargasAsignado) {
      toast.error("Asigna tu montacargas primero");
      return;
    }

    const cant = parseFloat(data.cantidadInicial);
    if (isNaN(cant) || cant <= 0) {
      toast.error("Cantidad inicial invalida");
      return;
    }

    setEnviando(true);
    try {
      await crearProducto({
        operadorUid: usuario.uid,
        operadorNombre: usuario.nombre,
        montacargas: usuario.montacargasAsignado,
        linea: data.linea,
        descripcion: data.descripcion.trim(),
        unidadMedida: data.unidadMedida as UnidadMedida,
        cantidadInicial: cant,
      });

      toast.success("Producto agregado a tu inventario");
      reset();
      onCreado?.();
      onCerrar();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Error al crear producto");
    } finally {
      setEnviando(false);
    }
  }

  function handleCerrar() {
    if (enviando) return;
    reset();
    onCerrar();
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={handleCerrar}
      titulo="Nuevo producto"
      subtitulo="Agrega un producto a tu inventario personal"
      ancho="md"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4">
        <SelectConNuevo
          label="Línea"
          valor={lineaSeleccionada}
          onChange={(v) => setValue("linea", v, { shouldValidate: true })}
          opciones={catalogos.lineas}
          tipo="lineas"
          placeholder="Selecciona linea"
          error={errors.linea?.message}
          puedeAgregar={usuario?.rol === "admin" || usuario?.rol === "supervisor"}
        />

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Descripcion del producto
          </label>
          <input
            type="text"
            placeholder="Ej. Arena silica, Saco cemento"
            {...register("descripcion")}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
          />
          {errors.descripcion && (
            <p className="text-red-500 text-xs mt-1">
              {errors.descripcion.message}
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Unidad de medida
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                setValue("unidadMedida", "kg", { shouldValidate: true })
              }
              className={cn(
                "px-3 py-2 rounded-lg border-2 text-sm font-semibold transition-all",
                unidadSeleccionada === "kg"
                  ? "border-brand bg-brand/5 text-brand"
                  : "border-slate-200 text-slate-600 hover:border-slate-300"
              )}
            >
              Kilos (kg)
            </button>
            <button
              type="button"
              onClick={() =>
                setValue("unidadMedida", "unidad", { shouldValidate: true })
              }
              className={cn(
                "px-3 py-2 rounded-lg border-2 text-sm font-semibold transition-all",
                unidadSeleccionada === "unidad"
                  ? "border-brand bg-brand/5 text-brand"
                  : "border-slate-200 text-slate-600 hover:border-slate-300"
              )}
            >
              Unidades (pz/sacos)
            </button>
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Cantidad inicial ({unidadSeleccionada})
          </label>
          <input
            type="number"
            step="0.01"
            placeholder="Ej. 5000"
            {...register("cantidadInicial")}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 font-mono"
          />
          {errors.cantidadInicial && (
            <p className="text-red-500 text-xs mt-1">
              {errors.cantidadInicial.message}
            </p>
          )}
        </div>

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
            className="flex-1 py-2.5 rounded-lg bg-brand text-white font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {enviando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <PackagePlus className="w-4 h-4" />
            )}
            Agregar
          </button>
        </div>
      </form>
    </Modal>
  );
}
