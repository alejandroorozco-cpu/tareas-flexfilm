import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, ShoppingCart } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { crearPedido } from "@/lib/pedidos";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import type { TipoCarga } from "@/types";

const schema = z.object({
  material: z.string().min(2, "Minimo 2 caracteres"),
  cantidad: z.string().min(1, "Obligatorio"),
  tipoCarga: z.enum(["sencillo", "full", "no_aplica"]),
  notas: z.string(),
});

type FormData = z.infer<typeof schema>;

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  onCreado?: () => void;
}

const TIPOS: { value: TipoCarga; label: string; desc: string }[] = [
  { value: "sencillo", label: "Sencillo", desc: "Camion de un solo remolque" },
  { value: "full", label: "Full", desc: "Camion con doble remolque" },
  { value: "no_aplica", label: "No aplica", desc: "Viene en otra cosa" },
];

export function ModalCrearPedido({ abierto, onCerrar, onCreado }: Props) {
  const { usuario } = useAuthStore();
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
      material: "",
      cantidad: "",
      tipoCarga: "no_aplica",
      notas: "",
    },
  });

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
      await crearPedido({
        material: data.material,
        cantidad: cant,
        tipoCarga: data.tipoCarga as TipoCarga,
        notas: data.notas,
        solicitadoPorUid: usuario.uid,
        solicitadoPorNombre: usuario.nombre,
        montacargas: usuario.montacargasAsignado ?? "Sin monta",
      });
      toast.success("Pedido registrado");
      reset();
      onCreado?.();
      onCerrar();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Error al registrar");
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
      titulo="Nuevo pedido"
      subtitulo="Solicita material"
      ancho="md"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4">
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Material
          </label>
          <input
            type="text"
            placeholder="Ej. Cemento gris, Arena silica"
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
            placeholder="Ej. 3"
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
          <p className="text-xs text-slate-400 mt-1">
            {TIPOS.find((t) => t.value === tipoSeleccionado)?.desc}
          </p>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            Notas <span className="text-slate-400 font-normal">(opcional)</span>
          </label>
          <textarea
            rows={3}
            placeholder="Detalles adicionales..."
            {...register("notas")}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand/50 resize-none"
          />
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
              <ShoppingCart className="w-4 h-4" />
            )}
            Registrar
          </button>
        </div>
      </form>
    </Modal>
  );
}
