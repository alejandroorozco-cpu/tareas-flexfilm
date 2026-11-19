import { Plus, Trash2, Image as ImageIcon } from "lucide-react";
import type { Material, TicketLinea } from "../types";

interface Props {
  materiales: Material[];
  lineas: TicketLinea[];
  pesoNetoTotal: number;
  pesoBrutoTotal: number;
  onAgregarLinea: () => void;
  onEliminarLinea: (index: number) => void;
  onLineaChange: (index: number, field: keyof TicketLinea, value: string) => void;
}

function bloquearTeclasInvalidas(e: React.KeyboardEvent<HTMLInputElement>) {
  if (["-", "+", "e", "E"].includes(e.key)) {
    e.preventDefault();
  }
}

export function TablaTickets({
  materiales,
  lineas,
  pesoNetoTotal,
  pesoBrutoTotal,
  onAgregarLinea,
  onEliminarLinea,
  onLineaChange,
}: Props) {
  return (
    <div>
      <div className="flex justify-between items-center mb-3">
        <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider">🎫 Tickets de la Remisión</h2>
        <button
          type="button"
          onClick={onAgregarLinea}
          className="text-xs font-bold text-brand bg-brand/10 px-3 py-1.5 rounded-lg hover:bg-brand/20 flex items-center gap-1 transition-colors"
        >
          <Plus className="w-3 h-3" /> Agregar Ticket
        </button>
      </div>

      <div className="space-y-3">
        {lineas.map((linea, index) => (
          <div
            key={linea.id_temp}
            className={`grid grid-cols-1 md:grid-cols-12 gap-2 p-3 rounded-xl border items-end ${
              linea.foto_url ? "bg-emerald-50/50 border-emerald-200" : "bg-slate-50 border-slate-200"
            }`}
          >
            <div className="md:col-span-2">
              <div className="flex items-center justify-between mb-0.5">
                <label className="block text-[10px] font-semibold text-slate-500">Ticket *</label>
                {linea.foto_url && (
                  <a
                    href={linea.foto_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 hover:underline"
                    title="Ver evidencia fotográfica del ticket"
                  >
                    <ImageIcon className="w-3 h-3" /> Foto
                  </a>
                )}
              </div>
              <input
                type="text"
                value={linea.ticket_no}
                onChange={(e) => onLineaChange(index, "ticket_no", e.target.value)}
                placeholder="Ej. 12345"
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded focus:ring-2 focus:ring-brand/20 outline-none bg-white"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Código Material *</label>
              <select
                value={linea.codigo}
                onChange={(e) => onLineaChange(index, "codigo", e.target.value)}
                className={`w-full px-2 py-1.5 text-xs border rounded focus:ring-2 focus:ring-brand/20 outline-none bg-white ${
                  !linea.codigo && linea.foto_url ? "border-amber-400 ring-1 ring-amber-300 font-semibold" : "border-slate-300"
                }`}
              >
                <option value="">Selecciona código...</option>
                {materiales.map((m) => (
                  <option key={m.id} value={m.codigo}>
                    {m.codigo} - {m.nombre_comun}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Cantidad</label>
              <input
                type="number"
                min="0"
                step="any"
                onKeyDown={bloquearTeclasInvalidas}
                value={linea.cantidad}
                onChange={(e) => onLineaChange(index, "cantidad", e.target.value)}
                placeholder="0"
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded focus:ring-2 focus:ring-brand/20 outline-none bg-white"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Peso Neto (Kg) *</label>
              <input
                type="number"
                min="0"
                step="any"
                onKeyDown={bloquearTeclasInvalidas}
                value={linea.peso_neto}
                onChange={(e) => onLineaChange(index, "peso_neto", e.target.value)}
                placeholder="0"
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded focus:ring-2 focus:ring-brand/20 outline-none bg-white"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Peso Bruto (Kg) *</label>
              <input
                type="number"
                min="0"
                step="any"
                onKeyDown={bloquearTeclasInvalidas}
                value={linea.peso_bruto}
                onChange={(e) => onLineaChange(index, "peso_bruto", e.target.value)}
                placeholder="0"
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded focus:ring-2 focus:ring-brand/20 outline-none bg-white"
              />
            </div>

            <div className="md:col-span-1 flex justify-center pb-1">
              <button
                type="button"
                onClick={() => onEliminarLinea(index)}
                disabled={lineas.length === 1}
                className="p-1.5 text-red-500 hover:bg-red-50 rounded disabled:opacity-30 transition-colors"
                title="Eliminar ticket"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-end gap-6 mt-4 pr-2">
        <div className="text-right">
          <p className="text-xs text-slate-500 font-semibold">Peso Neto Total</p>
          <p className="text-lg font-bold text-brand">{pesoNetoTotal.toFixed(2)} Kg</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-slate-500 font-semibold">Peso Bruto Total</p>
          <p className="text-lg font-bold text-brand">{pesoBrutoTotal.toFixed(2)} Kg</p>
        </div>
      </div>
    </div>
  );
}