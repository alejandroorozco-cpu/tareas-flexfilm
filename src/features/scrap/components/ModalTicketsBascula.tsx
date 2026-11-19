import { useState, useEffect } from "react";
import { X, Scale, CheckSquare, Square, Image as ImageIcon, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { TicketBascula } from "../types";
import { listarTicketsBasculaPendientes } from "../services/scrapService";

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  onImportar: (seleccionados: TicketBascula[]) => void;
}

export function ModalTicketsBascula({ abierto, onCerrar, onImportar }: Props) {
  const [tickets, setTickets] = useState<TicketBascula[]>([]);
  const [seleccionados, setSeleccionados] = useState<Set<number>>(new Set());
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setCargando(true);
    setSeleccionados(new Set());
    listarTicketsBasculaPendientes()
      .then((data) => setTickets(data))
      .catch((e) => toast.error("Error al cargar tickets de báscula: " + e.message))
      .finally(() => setCargando(false));
  }, [abierto]);

  if (!abierto) return null;

  const toggle = (id: number) => {
    setSeleccionados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const confirmar = () => {
    const elegidos = tickets.filter((t) => seleccionados.has(t.id));
    if (elegidos.length === 0) {
      toast.error("Selecciona al menos un ticket de báscula");
      return;
    }
    onImportar(elegidos);
    onCerrar();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={onCerrar}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="font-bold text-base">Tickets Pendientes de Báscula</h3>
              <p className="text-[11px] text-slate-300">Selecciona los tickets para cargar sus pesos, proveedor, placas y evidencia.</p>
            </div>
          </div>
          <button onClick={onCerrar} className="p-1.5 rounded-lg hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {cargando ? (
            <div className="py-12 flex justify-center text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          ) : tickets.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm border border-dashed border-slate-300 rounded-xl">
              No hay tickets pendientes enviados desde báscula.
            </div>
          ) : (
            <div className="space-y-2">
              {tickets.map((t) => {
                const marcado = seleccionados.has(t.id);
                return (
                  <div
                    key={t.id}
                    onClick={() => toggle(t.id)}
                    className={`p-3 rounded-xl border cursor-pointer transition flex items-center justify-between gap-3 ${
                      marcado ? "bg-emerald-50 border-emerald-400" : "bg-slate-50 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {marcado ? (
                        <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-sm text-blue-700">Ticket #{t.ticket_no}</span>
                          <span className="text-xs bg-slate-800 text-white px-2 py-0.5 rounded font-mono">
                            Placas: {t.placas_caja}
                          </span>
                          <span className="text-xs text-slate-500">{t.fecha_pesaje}</span>
                        </div>
                        <div className="text-xs font-semibold text-slate-700 truncate mt-0.5">{t.consignatario_nombre}</div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          Neto: <b>{Number(t.peso_neto).toFixed(2)} Kg</b> · Bruto: <b>{Number(t.peso_bruto).toFixed(2)} Kg</b>
                        </div>
                      </div>
                    </div>

                    <a
                      href={t.foto_url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-emerald-600" /> Ver Foto
                    </a>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-between items-center">
          <span className="text-xs font-bold text-slate-600">{seleccionados.size} ticket(s) seleccionado(s)</span>
          <div className="flex gap-2">
            <button type="button" onClick={onCerrar} className="px-4 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              Cancelar
            </button>
            <button
              type="button"
              onClick={confirmar}
              disabled={seleccionados.size === 0}
              className="px-5 py-2 text-sm font-bold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50"
            >
              Cargar a la Remisión
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}