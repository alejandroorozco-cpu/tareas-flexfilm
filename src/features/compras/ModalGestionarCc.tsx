import { useEffect, useState } from "react";
import { X, Plus, Trash2, Mail, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";

interface Props {
  proveedorNombre: string;
  proveedorEmail: string;
  onClose: () => void;
}

export function ModalGestionarCc({ proveedorNombre, proveedorEmail, onClose }: Props) {
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [listaCc, setListaCc] = useState<string[]>([]);
  const [nuevoCc, setNuevoCc] = useState("");

  async function cargar() {
    setCargando(true);
    try {
      const { data, error } = await supabase
        .from("proveedores_cc")
        .select("cc_email")
        .eq("proveedor_email", proveedorEmail);

      if (error) throw error;
      setListaCc((data || []).map((c: any) => c.cc_email));
    } catch (e: any) {
      console.error(e);
      toast.error("Error al cargar copias: " + e.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function agregar() {
    if (!nuevoCc.trim()) return;

    // Validación simple de email
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nuevoCc)) {
      toast.error("Email inválido");
      return;
    }

    // Evitar duplicados en UI
    if (listaCc.includes(nuevoCc.trim())) {
      toast.error("Ese correo ya está en la lista");
      return;
    }

    setGuardando(true);
    try {
      const { error } = await supabase
        .from("proveedores_cc")
        .insert({
          proveedor_email: proveedorEmail,
          cc_email: nuevoCc.trim(),
        });

      if (error) throw error;
      setListaCc([...listaCc, nuevoCc.trim()]);
      setNuevoCc("");
      toast.success("Copia agregada");
    } catch (e: any) {
      console.error(e);
      toast.error("Error al agregar: " + e.message);
    } finally {
      setGuardando(false);
    }
  }

  async function eliminar(email: string) {
    setGuardando(true);
    try {
      const { error } = await supabase
        .from("proveedores_cc")
        .delete()
        .eq("proveedor_email", proveedorEmail)
        .eq("cc_email", email);

      if (error) throw error;
      setListaCc(listaCc.filter((c) => c !== email));
      toast.success("Copia eliminada");
    } catch (e: any) {
      console.error(e);
      toast.error("Error al eliminar: " + e.message);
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
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Copias (CC)</h2>
            <p className="text-xs text-slate-500 mt-0.5">{proveedorNombre}</p>
            <p className="text-xs text-slate-400 font-mono">{proveedorEmail}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Lista actual */}
          {cargando ? (
            <div className="flex items-center justify-center py-6 text-slate-400 gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              Cargando...
            </div>
          ) : listaCc.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-4">
              No hay copias asignadas a este proveedor.
            </p>
          ) : (
            <div className="space-y-2">
              {listaCc.map((email, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200"
                >
                  <Mail className="w-4 h-4 text-slate-400 flex-shrink-0" />
                  <span className="flex-1 text-sm font-mono truncate">{email}</span>
                  <button
                    onClick={() => eliminar(email)}
                    disabled={guardando}
                    className="p-1.5 rounded text-red-500 hover:bg-red-50 transition disabled:opacity-50"
                    title="Eliminar"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Agregar nuevo */}
          <div className="pt-3 border-t border-slate-200">
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Agregar nuevo correo
            </label>
            <div className="flex gap-2">
              <input
                type="email"
                value={nuevoCc}
                onChange={(e) => setNuevoCc(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && agregar()}
                placeholder="correo@ejemplo.com"
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
              />
              <button
                onClick={agregar}
                disabled={guardando || !nuevoCc.trim()}
                className="flex items-center gap-1 px-3 py-2 rounded-lg bg-brand text-white text-sm font-semibold hover:bg-brand-dark transition disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                Agregar
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-700 transition"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}