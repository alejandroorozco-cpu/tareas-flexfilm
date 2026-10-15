import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { actualizarPedido } from "@/lib/pedidos";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import type { Pedido, TipoCarga } from "@/types";

const schema = z.object({
  material: z.string().min(2, "Minimo 2 caracteres"),
  cantidad: z.string().min(1, "Obligatorio"),
  tipoCarga: z.enum(["sencillo", "full", "no_aplica"]),
  notas: z.string(),
});

type FormData = z.infer<typeof schema>;

interface Props {
  pedido: Pedido | null;
  onCerrar: () => void;
  onActualizado?: () => void;
}

const TIPOS: { value: TipoCarga; label: string }[] = [
  { value: "sencillo", label: "Sencillo" },
  { value: "full", label: "Full" },
  { value: "no_aplica", label: "No aplica" },
];

export function ModalEditarPedido({ pedido, onCerrar, onActualizado }: Props) {
  const { usuario } = useAuthStore();
  const [enviando, setEnviando] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    values: pedido
      ? {
          material: pedido.material,
          cantidad: String(pedido.cantidad),
          tipoCarga: pedido.tipoCarga,
          notas: pedido.notas,
        }
      : undefined,
  });

  if (!pedido) return null;

  const tipoSeleccionado = watch("tipoCarga");

  async function onSubmit(data: FormData) {
    if (!usuario) return;
    const cant = parseFloat(data.cantidad);
    if (isNaN(cant) || cant <= 0) {
      toast.error("Cantidad invalida");
      return;
    }
    setEnviando(true);
    try {
      await actualizarPedido(
        pedido!.id,
        {
          material: data.material,
          cantidad: cant,
          tipoCarga: data.tipoCarga as TipoCarga,
          notas: data.notas,
        },
        usuario.uid,
        usuario.nombre
      );
      toast.success("Pedido actualizado");
      onActualizado?.();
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
      abierto={!!pedido}
      onCerrar={onCerrar}
      titulo="Editar pedido"
      subtitulo={"Solicitado por " + pedido.solicitadoPorNombre}
      ancho="md"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4">
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Material
          </label>
          <input
            type="text"
            {...register("material")}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50"
          />
          {errors.material && (
            <p className="text-red-500 text-xs mt-1">
              {errors.material.message}
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Cantidad
          </label>
          <input
            type="number"
            step="0.01"
            min="0"
            {...register("cantidad")}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 font-mono"
          />
          {errors.cantidad && (
            <p className="text-red-500 text-xs mt-1">
              {errors.cantidad.message}
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Tipo de carga
          </label>
          <div className="grid grid-cols-3 gap-2">
            {TIPOS.map((t) => (
              <button
                type="button"
                key={t.value}
                onClick={() =>
                  setValue("tipoCarga", t.value, { shouldValidate: true })
                }
                className={cn(
                  "px-3 py-2.5 rounded-lg border-2 text-sm font-semibold transition-all",
                  tipoSeleccionado === t.value
                    ? "border-brand bg-brand/5 text-brand"
                    : "border-slate-200 text-slate-600 hover:border-slate-300"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Notas
          </label>
          <textarea
            rows={3}
            {...register("notas")}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 resize-none"
          />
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
              <Save className="w-4 h-4" />
            )}
            Guardar
          </button>
        </div>
      </form>
    </Modal>
  );
}
