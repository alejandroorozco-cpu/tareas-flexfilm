import { useMemo, useState } from "react";
import { ExternalLink, RefreshCw, Search } from "lucide-react";
import type { RegistroResponsivaDb } from "../services/responsivaSupabaseService";

interface Props {
  registros: RegistroResponsivaDb[];
  cargando: boolean;
  onRecargar: () => void;
}

export function TablaResponsivasSupabase({ registros, cargando, onRecargar }: Props) {
  const [filtro, setFiltro] = useState("");

  const filtrados = useMemo(() => {
    const q = filtro.trim().toUpperCase();
    if (!q) return registros;
    return registros.filter((r) => {
      const mats = Array.isArray(r.materiales) ? JSON.stringify(r.materiales).toUpperCase() : "";
      return (
        r.folio.toUpperCase().includes(q) ||
        r.empleado_id.toUpperCase().includes(q) ||
        r.empleado_nombre.toUpperCase().includes(q) ||
        r.area.toUpperCase().includes(q) ||
        mats.includes(q)
      );
    });
  }, [registros, filtro]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Responsivas en Supabase</h2>
          <p className="text-xs text-slate-500">Consulta rápida por folio, empleado, área o código</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              placeholder="Buscar folio, empleado o código..."
              className="w-full border border-slate-300 rounded-lg pl-9 pr-3 py-1.5 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <button
            type="button"
            onClick={onRecargar}
            disabled={cargando}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${cargando ? "animate-spin" : ""}`} />
            Actualizar
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <th className="py-2.5 px-3 font-semibold">Folio</th>
              <th className="py-2.5 px-3 font-semibold">Empleado</th>
              <th className="py-2.5 px-3 font-semibold">Área</th>
              <th className="py-2.5 px-3 font-semibold">Evidencias TG</th>
              <th className="py-2.5 px-3 font-semibold">Hoja Drive</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtrados.map((reg) => {
              const fotosOk = Array.isArray(reg.telegram_evidencias)
                ? reg.telegram_evidencias.filter((e) => e.enviado).length
                : 0;
              return (
                <tr key={reg.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">{reg.folio}</td>
                  <td className="py-2.5 px-3 text-slate-800">
                    {reg.empleado_nombre} <span className="text-slate-400">({reg.empleado_id})</span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">{reg.area}</td>
                  <td className="py-2.5 px-3 text-slate-700">{fotosOk} enviada(s)</td>
                  <td className="py-2.5 px-3">
                    {reg.drive_url ? (
                      <a
                        href={reg.drive_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium"
                      >
                        Abrir hoja <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <span className="text-slate-400">Sin enlace</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {!cargando && filtrados.length === 0 && (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-400">
                  No hay responsivas registradas con ese criterio.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}