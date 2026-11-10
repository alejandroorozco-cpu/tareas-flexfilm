// src/features/scrap/components/SeccionTransporte.tsx
import { Plus } from "lucide-react";
import type { DatosRemision, CampoTransporte } from "../types";

interface Props {
  datos: DatosRemision;
  cajas: string[];
  placas: string[];
  conductores: string[];
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  onAbrirModal: (campo: CampoTransporte) => void;
}

export function SeccionTransporte({
  datos,
  cajas,
  placas,
  conductores,
  onChange,
  onAbrirModal,
}: Props) {
  return (
    <div>
      <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-3">🚚 Transporte</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        
        {/* Caja */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Caja No.</label>
          <select
            name="caja_no"
            value={datos.caja_no}
            onChange={onChange}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
          >
            {cajas.map((c, i) => (
              <option key={i} value={c}>{c}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onAbrirModal("caja_no")}
            className="text-[10px] text-brand mt-1 flex items-center gap-1 hover:underline transition-colors"
          >
            <Plus className="w-3 h-3" /> Nueva caja
          </button>
        </div>

        {/* Placas */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Placas Caja</label>
          <select
            name="placas_caja"
            value={datos.placas_caja}
            onChange={onChange}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
          >
            {placas.map((p, i) => (
              <option key={i} value={p}>{p}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onAbrirModal("placas_caja")}
            className="text-[10px] text-brand mt-1 flex items-center gap-1 hover:underline transition-colors"
          >
            <Plus className="w-3 h-3" /> Nuevas placas
          </button>
        </div>

        {/* Conductor */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Conductor</label>
          <select
            name="conductor"
            value={datos.conductor}
            onChange={onChange}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
          >
            {conductores.map((c, i) => (
              <option key={i} value={c}>{c}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onAbrirModal("conductor")}
            className="text-[10px] text-brand mt-1 flex items-center gap-1 hover:underline transition-colors"
          >
            <Plus className="w-3 h-3" /> Nuevo conductor
          </button>
        </div>

      </div>
    </div>
  );
}
