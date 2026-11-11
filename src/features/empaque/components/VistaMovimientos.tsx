// src/features/empaque/components/VistaMovimientos.tsx
import { Plus } from "lucide-react";
import type { MovimientoEmpaque, MaterialEmpaque } from "../types";

interface Props {
  movimientos: MovimientoEmpaque[];
  materiales: MaterialEmpaque[];
  onNuevo: () => void;
}

export function VistaMovimientos({ movimientos, materiales, onNuevo }: Props) {
  function getMaterial(id: number): MaterialEmpaque | undefined {
    return materiales.find((m) => m.id === id);
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          onClick={onNuevo}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-brand text-white text-sm font-semibold hover:bg-brand-dark transition"
        >
          <Plus className="w-4 h-4" /> Registrar Movimiento
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr className="text-xs font-bold uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3">Fecha</th>
              <th className="px-4 py-3">Material</th>
              <th className="px-4 py-3 text-center">Tipo</th>
              <th className="px-4 py-3 text-right">Cantidad</th>
              <th className="px-4 py-3">Motivo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {movimientos.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No hay movimientos registrados.
                </td>
              </tr>
            ) : (
              movimientos.map((m) => {
                const mat = getMaterial(m.material_id);
                return (
                  <tr key={m.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 text-slate-600">
                      {new Date(m.creado_en).toLocaleString("es-MX")}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs text-brand">{mat?.codigo || "—"}</div>
                      <div className="text-slate-700">{mat?.nombre || "Material eliminado"}</div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-bold ${
                          m.tipo === "entrada"
                            ? "bg-green-100 text-green-700"
                            : m.tipo === "salida"
                            ? "bg-red-100 text-red-700"
                            : "bg-blue-100 text-blue-700"
                        }`}
                      >
                        {m.tipo.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold">
                      {m.cantidad} {mat?.unidad || ""}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{m.motivo || "—"}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}