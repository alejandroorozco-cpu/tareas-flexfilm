import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { X, Save, Loader2, Building2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import type { ProveedorTemporal } from "@/types/compras";
import { useAuthStore } from "@/store/authStore";

export const proveedorTemporalSchema = z.object({
  vendor_name: z.string().trim().min(2, "El nombre del proveedor es obligatorio"),
  email_address: z.string().trim().email("Ingresa un correo electrónico válido"),
  phone_number: z.string().trim().optional(),
  contact_person_name: z.string().trim().optional(),
  notas: z.string().trim().optional(),
});

export type ProveedorTemporalFormValues = z.infer<typeof proveedorTemporalSchema>;

interface Props {
  onClose: () => void;
  onCreado: (proveedor: ProveedorTemporal) => void;
}

export function ModalCrearProveedorTemporal({ onClose, onCreado }: Props) {
  const { usuario } = useAuthStore();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProveedorTemporalFormValues>({
    resolver: zodResolver(proveedorTemporalSchema),
    defaultValues: {
      vendor_name: "",
      email_address: "",
      phone_number: "",
      contact_person_name: "",
      notas: "",
    },
  });

  async function onSubmit(values: ProveedorTemporalFormValues) {
    try {
      const { data, error } = await supabase
        .from("proveedores_temporales")
        .insert({
          vendor_name: values.vendor_name,
          email_address: values.email_address.toLowerCase(),
          phone_number: values.phone_number || null,
          contact_person_name: values.contact_person_name || null,
          notas: values.notas || null,
          activo: true,
          creado_por: usuario?.uid,
          creado_por_nombre: usuario?.nombre,
        })
        .select()
        .single();

      if (error) throw error;

      toast.success("Proveedor temporal creado");
      onCreado(data as ProveedorTemporal);
      onClose();
    } catch (e: any) {
      console.error(e);
      toast.error("Error: " + e.message);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-amber-100">
              <Building2 className="w-5 h-5 text-amber-700" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Nuevo proveedor temporal
              </h2>
              <p className="text-xs text-slate-500">
                Se guarda aparte del listado oficial
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)}>
          <div className="p-5 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Nombre del proveedor *
              </label>
              <input
                type="text"
                {...register("vendor_name")}
                placeholder="Ej: MRO SUPPLIES"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
              />
              {errors.vendor_name && (
                <p className="text-xs text-red-600 mt-1">{errors.vendor_name.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Email *
              </label>
              <input
                type="email"
                {...register("email_address")}
                placeholder="proveedor@ejemplo.com"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
              />
              {errors.email_address && (
                <p className="text-xs text-red-600 mt-1">{errors.email_address.message}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Teléfono
                </label>
                <input
                  type="text"
                  {...register("phone_number")}
                  placeholder="+52..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Contacto
                </label>
                <input
                  type="text"
                  {...register("contact_person_name")}
                  placeholder="Nombre"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Notas
              </label>
              <textarea
                rows={2}
                {...register("notas")}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 resize-none"
                placeholder="Observaciones..."
              />
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
              <p className="font-semibold mb-1">Proveedor temporal</p>
              <p>
                Se guarda en una tabla separada. No se borrará al sincronizar el Sheet oficial.
              </p>
            </div>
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
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Crear proveedor
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}