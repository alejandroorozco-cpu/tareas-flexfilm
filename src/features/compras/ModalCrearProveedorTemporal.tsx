import { useState } from "react";
import { X, Save, Loader2, Building2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import type { ProveedorTemporal } from "@/types/compras";
import { useAuthStore } from "@/store/authStore";

interface Props {
  onClose: () => void;
  onCreado: (proveedor: ProveedorTemporal) => void;
}

export function ModalCrearProveedorTemporal({ onClose, onCreado }: Props) {
  const { usuario } = useAuthStore();
  const [guardando, setGuardando] = useState(false);
  const [form, setForm] = useState({
    vendor_name: "",
    email_address: "",
    phone_number: "",
    contact_person_name: "",
    notas: "",
  });

  function set(campo: keyof typeof form, valor: string) {
    setForm((f) => ({ ...f, [campo]: valor }));
  }

  async function guardar() {
    if (!form.vendor_name.trim()) {
      toast.error("Falta el nombre del proveedor");
      return;
    }
    if (!form.email_address.trim()) {
      toast.error("Falta el email");
      return;
    }

    // Validar email básico
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email_address)) {
      toast.error("Email inválido");
      return;
    }

    setGuardando(true);
    try {
      const { data, error } = await supabase
        .from("proveedores_temporales")
        .insert({
          vendor_name: form.vendor_name.trim(),
          email_address: form.email_address.trim().toLowerCase(),
          phone_number: form.phone_number.trim() || null,
          contact_person_name: form.contact_person_name.trim() || null,
          notas: form.notas.trim() || null,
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
    } finally {
      setGuardando(false);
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

        <div className="p-5 space-y-3">
          <Campo
            label="Nombre del proveedor *"
            value={form.vendor_name}
            onChange={(v) => set("vendor_name", v)}
            placeholder="Ej: MRO SUPPLIES"
          />
          <Campo
            label="Email *"
            type="email"
            value={form.email_address}
            onChange={(v) => set("email_address", v)}
            placeholder="proveedor@ejemplo.com"
          />
          <div className="grid grid-cols-2 gap-3">
            <Campo
              label="Teléfono"
              value={form.phone_number}
              onChange={(v) => set("phone_number", v)}
              placeholder="+52..."
            />
            <Campo
              label="Contacto"
              value={form.contact_person_name}
              onChange={(v) => set("contact_person_name", v)}
              placeholder="Nombre"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Notas
            </label>
            <textarea
              rows={2}
              value={form.notas}
              onChange={(e) => set("notas", e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 resize-none"
              placeholder="Observaciones..."
            />
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
            <p className="font-semibold mb-1">Proveedor temporal</p>
            <p>
              Se guarda en una tabla separada. No se borrará al sincronizar
              el Sheet oficial.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 p-4 border-t border-slate-200">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-slate-300 transition"
          >
            Cancelar
          </button>
          <button
            onClick={guardar}
            disabled={guardando}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50"
          >
            {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Crear proveedor
          </button>
        </div>
      </div>
    </div>
  );
}

function Campo({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
      />
    </div>
  );
}