// src/features/empaque/components/VistaInventario.tsx
import { Plus, Pencil, Trash2, AlertCircle } from "lucide-react";
import type { MaterialEmpaque } from "../types";

interface Props {
  materiales: MaterialEmpaque[];
  busqueda: string;
  onNuevo: () => void;
  onEditar: (m: MaterialEmpaque) => void;
  onEliminar: (id: number) => void;
}

export function VistaInventario({ materiales, busqueda, onNuevo, onEditar, onEliminar }: Props) {
  const filtrados = materiales.filter(
    (m) =>
      m.codigo.toLowerCase().includes(busqueda.toLowerCase()) ||
      m.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
      m.tipo.toLowerCase().includes(busqueda.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          onClick={onNuevo}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-brand text-white text-sm font-semibold hover:bg-brand-dark transition"
        >
          <Plus className="w-4 h-4" /> Nuevo Material
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr className="text-xs font-bold uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3">Código</th>
              <th className="px-4 py-3">Nombre</th>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3">Medida</th>
              <th className="px-4 py-3 text-right">Stock</th>
              <th className="px-4 py-3 text-right">Mín.</th>
              <th className="px-4 py-3">Ubicación</th>
              <th className="px-4 py-3 text-center">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtrados.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                  No hay materiales registrados.
                </td>
              </tr>
            ) : (
              filtrados.map((m) => {
                const bajoStock = m.stock_actual <= m.stock_minimo;
                return (
                  <tr key={m.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 font-mono font-semibold text-brand">{m.codigo}</td>
                    <td className="px-4 py-3">{m.nombre}</td>
                    <td className="px-4 py-3 text-slate-500">{m.tipo}</td>
                    <td className="px-4 py-3 text-slate-500">{m.medida || "—"}</td>
                    <td className={`px-4 py-3 text-right font-bold ${bajoStock ? "text-red-600" : "text-slate-900"}`}>
                      <div className="flex items-center justify-end gap-1">
                        {bajoStock && <AlertCircle className="w-3.5 h-3.5" />}
                        {m.stock_actual} {m.unidad}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-500">{m.stock_minimo} {m.unidad}</td>
                    <td className="px-4 py-3 text-slate-500">{m.ubicacion || "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => onEditar(m)}
                          className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition"
                          title="Editar"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onEliminar(m.id)}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition"
                          title="Eliminar"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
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