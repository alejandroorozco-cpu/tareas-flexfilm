// src/features/empaque/components/ModalMaterial.tsx
import { useState, useEffect } from "react";
import { X, Save, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";
import { crearMaterial, actualizarMaterial } from "../services/empaqueApi";
import type { MaterialEmpaque, NuevoMaterialForm } from "../types";

interface Props {
  abierto: boolean;
  material: MaterialEmpaque | null;
  onCerrar: () => void;
  onGuardado: () => void;
}

const FORM_INICIAL: NuevoMaterialForm = {
  codigo: "",
  nombre: "",
  tipo: "",
  medida: "",
  unidad: "PIEZA",
  stock_actual: "0",
  stock_minimo: "0",
  ubicacion: "",
};

export function ModalMaterial({ abierto, material, onCerrar, onGuardado }: Props) {
  const { usuario } = useAuthStore();
  const [form, setForm] = useState<NuevoMaterialForm>(FORM_INICIAL);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (material) {
      setForm({
        codigo: material.codigo,
        nombre: material.nombre,
        tipo: material.tipo,
        medida: material.medida || "",
        unidad: material.unidad,
        stock_actual: String(material.stock_actual),
        stock_minimo: String(material.stock_minimo),
        ubicacion: material.ubicacion || "",
      });
    } else {
      setForm(FORM_INICIAL);
    }
  }, [material, abierto]);

  function set(campo: keyof NuevoMaterialForm, valor: string) {
    setForm((f) => ({ ...f, [campo]: valor }));
  }

  async function guardar() {
    if (!form.codigo.trim() || !form.nombre.trim() || !form.tipo.trim()) {
      toast.error("Código, Nombre y Tipo son obligatorios");
      return;
    }
    setGuardando(true);
    try {
      const payload = {
        codigo: form.codigo.toUpperCase().trim(),
        nombre: form.nombre.trim(),
        tipo: form.tipo.trim(),
        medida: form.medida.trim() || null,
        unidad: form.unidad.trim(),
        stock_actual: Number(form.stock_actual) || 0,
        stock_minimo: Number(form.stock_minimo) || 0,
        ubicacion: form.ubicacion.trim() || null,
        creado_por: usuario?.uid || null,
      };

      if (material) {
        await actualizarMaterial(material.id, payload);
        toast.success("Material actualizado");
      } else {
        await crearMaterial(payload);
        toast.success("Material creado");
      }
      onGuardado();
      onCerrar();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Error desconocido";
      toast.error("Error: " + msg);
    } finally {
      setGuardando(false);
    }
  }

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={onCerrar}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <h2 className="text-lg font-bold text-slate-900">
            {material ? "Editar Material" : "Nuevo Material"}
          </h2>
          <button onClick={onCerrar} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3 max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Código *" value={form.codigo} onChange={(v) => set("codigo", v.toUpperCase())} />
            <Campo label="Tipo *" value={form.tipo} onChange={(v) => set("tipo", v)} placeholder="Tarima, Caja, etc." />
          </div>
          <Campo label="Nombre *" value={form.nombre} onChange={(v) => set("nombre", v)} />
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Medida" value={form.medida} onChange={(v) => set("medida", v)} placeholder="Ej. 1.2x1x0.15" />
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Unidad</label>
              <select
                value={form.unidad}
                onChange={(e) => set("unidad", e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/30 outline-none"
              >
                <option value="PIEZA">PIEZA</option>
                <option value="KG">KG</option>
                <option value="EA">EA</option>
                <option value="METRO">METRO</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Stock Actual" type="number" value={form.stock_actual} onChange={(v) => set("stock_actual", v)} />
            <Campo label="Stock Mínimo" type="number" value={form.stock_minimo} onChange={(v) => set("stock_minimo", v)} />
          </div>
          <Campo label="Ubicación" value={form.ubicacion} onChange={(v) => set("ubicacion", v)} placeholder="Ej. Almacén A - Estante 3" />
        </div>

        <div className="flex justify-end gap-2 p-4 border-t border-slate-200">
          <button onClick={onCerrar} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-sm font-semibold hover:bg-slate-200">
            Cancelar
          </button>
          <button
            onClick={guardar}
            disabled={guardando}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-brand text-white text-sm font-semibold hover:bg-brand-dark disabled:opacity-50"
          >
            {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Guardar
          </button>
        </div>
      </div>
    </div>
  );
}

function Campo({
  label, value, onChange, type = "text", placeholder,
}: {
  label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-semibold text-slate-600 mb-1">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/30 outline-none"
      />
    </div>
  );
}