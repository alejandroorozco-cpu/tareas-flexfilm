import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { X, Save, Loader2, Building2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import type { ProveedorTemporal } from "@/types/compras";
import {
  proveedorTemporalSchema,
  type ProveedorTemporalFormValues,
} from "./ModalCrearProveedorTemporal";

interface Props {
  proveedor: ProveedorTemporal;
  onClose: () => void;
  onGuardado: () => void;
}

export function ModalEditarProveedorTemporal({
  proveedor,
  onClose,
  onGuardado,
}: Props) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProveedorTemporalFormValues>({
    resolver: zodResolver(proveedorTemporalSchema),
    defaultValues: {
      vendor_name: proveedor.vendor_name,
      email_address: proveedor.email_address,
      phone_number: proveedor.phone_number || "",
      contact_person_name: proveedor.contact_person_name || "",
      notas: proveedor.notas || "",
    },
  });

  async function onSubmit(values: ProveedorTemporalFormValues) {
    try {
      const { error } = await supabase
        .from("proveedores_temporales")
        .update({
          vendor_name: values.vendor_name,
          email_address: values.email_address.toLowerCase(),
          phone_number: values.phone_number || null,
          contact_person_name: values.contact_person_name || null,
          notas: values.notas || null,
        })
        .eq("id", proveedor.id);

      if (error) throw error;

      toast.success("Proveedor actualizado");
      onGuardado();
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
                Editar proveedor temporal
              </h2>
              <p className="text-xs text-slate-500">{proveedor.vendor_name}</p>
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
              />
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
              Guardar cambios
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}