// src/features/scrap/components/ModalAgregarOpcion.tsx
import { useState } from "react";
import { Plus } from "lucide-react";
import type { CampoTransporte } from "../types";

interface Props {
  abierto: boolean;
  campo: CampoTransporte | null;
  onAgregar: (valor: string) => void;
  onCancelar: () => void;
}

export function ModalAgregarOpcion({ abierto, campo, onAgregar, onCancelar }: Props) {
  const [valor, setValor] = useState("");

  if (!abierto || !campo) return null;

  const titulos: Record<CampoTransporte, string> = {
    caja_no: "Agregar Nueva Caja",
    placas_caja: "Agregar Nuevas Placas",
    conductor: "Agregar Nuevo Conductor",
  };

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!valor.trim()) return;
    onAgregar(valor);
    setValor("");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-xl w-full max-w-sm overflow-hidden">
        <div className="p-6">
          <h3 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
            <Plus className="w-5 h-5 text-brand" />
            {titulos[campo]}
          </h3>
          
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Valor
          </label>
          <input
            type="text"
            autoFocus
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg mb-6 focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none"
            placeholder="Escribe aquí..."
          />
          
          <div className="flex gap-3 w-full">
            <button
              type="button"
              onClick={() => { setValor(""); onCancelar(); }}
              className="flex-1 px-4 py-2 bg-slate-100 text-slate-700 font-semibold rounded-lg hover:bg-slate-200 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!valor.trim()}
              className="flex-1 px-4 py-2 bg-brand text-white font-semibold rounded-lg hover:bg-brand-dark transition-colors disabled:opacity-50"
            >
              Guardar
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
