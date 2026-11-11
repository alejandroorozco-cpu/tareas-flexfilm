// src/features/empaque/components/ModalMovimiento.tsx
import { useState } from "react";
import { X, Save, Loader2, ArrowDownCircle, ArrowUpCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/store/authStore";
import { registrarMovimiento } from "../services/empaqueApi";
import type { MaterialEmpaque } from "../types";

interface Props {
  abierto: boolean;
  materiales: MaterialEmpaque[];
  onCerrar: () => void;
  onGuardado: () => void;
}

export function ModalMovimiento({ abierto, materiales, onCerrar, onGuardado }: Props) {
  const { usuario } = useAuthStore();
  const [materialId, setMaterialId] = useState<number | "">("");
  const [tipo, setTipo] = useState<"entrada" | "salida" | "ajuste">("entrada");
  const [cantidad, setCantidad] = useState("");
  const [motivo, setMotivo] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function guardar() {
    if (!materialId || !cantidad) {
      toast.error("Selecciona un material y una cantidad");
      return;
    }
    setGuardando(true);
    try {
      await registrarMovimiento({
        material_id: Number(materialId),
        tipo,
        cantidad: Number(cantidad),
        motivo: motivo.trim() || null,
        creado_por: usuario?.uid || null,
      });
      toast.success("Movimiento registrado");
      setMaterialId("");
      setCantidad("");
      setMotivo("");
      setTipo("entrada");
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
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <h2 className="text-lg font-bold text-slate-900">Registrar Movimiento</h2>
          <button onClick={onCerrar} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Material *</label>
            <select
              value={materialId}
              onChange={(e) => setMaterialId(e.target.value ? Number(e.target.value) : "")}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/30 outline-none"
            >
              <option value="">Selecciona un material...</option>
              {materiales.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.codigo} - {m.nombre} (Stock: {m.stock_actual} {m.unidad})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Tipo *</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setTipo("entrada")}
                className={`flex flex-col items-center gap-1 p-2 rounded-lg border-2 text-xs font-semibold ${
                  tipo === "entrada" ? "border-green-500 bg-green-50 text-green-700" : "border-slate-200 text-slate-500"
                }`}
              >
                <ArrowDownCircle className="w-5 h-5" /> Entrada
              </button>
              <button
                type="button"
                onClick={() => setTipo("salida")}
                className={`flex flex-col items-center gap-1 p-2 rounded-lg border-2 text-xs font-semibold ${
                  tipo === "salida" ? "border-red-500 bg-red-50 text-red-700" : "border-slate-200 text-slate-500"
                }`}
              >
                <ArrowUpCircle className="w-5 h-5" /> Salida
              </button>
              <button
                type="button"
                onClick={() => setTipo("ajuste")}
                className={`flex flex-col items-center gap-1 p-2 rounded-lg border-2 text-xs font-semibold ${
                  tipo === "ajuste" ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200 text-slate-500"
                }`}
              >
                <RefreshCw className="w-5 h-5" /> Ajuste
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Cantidad *</label>
            <input
              type="number"
              value={cantidad}
              onChange={(e) => setCantidad(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/30 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Motivo</label>
            <textarea
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/30 outline-none resize-none"
              placeholder="Ej. Recepción de proveedor, merma, etc."
            />
          </div>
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