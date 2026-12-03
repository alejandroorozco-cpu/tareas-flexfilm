import { useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, ExternalLink, FileSpreadsheet } from "lucide-react";
import {
  consultarResponsivasGuardadas,
  type RegistroResponsivaDb,
} from "../services/responsivaSupabaseService";

interface Props {
  refreshKey?: number;
  registros?: RegistroResponsivaDb[];
  cargando?: boolean;
  onRecargar?: () => void | Promise<void>;
}

export function TablaResponsivasSupabase({
  refreshKey = 0,
  registros: registrosExternos,
  cargando: cargandoExterno,
  onRecargar,
}: Props) {
  const [registrosLocales, setRegistrosLocales] = useState<RegistroResponsivaDb[]>([]);
  const [cargandoLocal, setCargandoLocal] = useState(false);
  const [filtro, setFiltro] = useState("");

  const cargar = async () => {
    if (onRecargar) {
      await onRecargar();
      return;
    }
    setCargandoLocal(true);
    try {
      const rows = await consultarResponsivasGuardadas(200);
      setRegistrosLocales(rows);
    } finally {
      setCargandoLocal(false);
    }
  };

  useEffect(() => {
    if (!registrosExternos) {
      void cargar();
    }
  }, [refreshKey, registrosExternos]);

  const registros = registrosExternos ?? registrosLocales;
  const cargando = cargandoExterno ?? cargandoLocal;

  const filtrados = useMemo(() => {
    const q = filtro.trim().toLowerCase();
    if (!q) return registros;
    return registros.filter((r) => {
      const enMateriales = Array.isArray(r.materiales)
        ? r.materiales.some(
            (m) =>
              String(m.cod || "").toLowerCase().includes(q) ||
              String(m.desc || "").toLowerCase().includes(q)
          )
        : false;
      return (
        String(r.folio || "").toLowerCase().includes(q) ||
        String(r.empleado_nombre || "").toLowerCase().includes(q) ||
        String(r.empleado_id || "").toLowerCase().includes(q) ||
        String(r.area || "").toLowerCase().includes(q) ||
        String(r.codigo || "").toLowerCase().includes(q) ||
        String(r.descripcion || "").toLowerCase().includes(q) ||
        enMateriales
      );
    });
  }, [registros, filtro]);

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-blue-600" />
            Responsivas en Supabase
          </h2>
          <p className="text-xs text-slate-500">
            Detalle por línea: folio, empleado, código, descripción y cantidad
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              placeholder="Buscar folio, empleado o código..."
              className="pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <button
            type="button"
            onClick={() => void cargar()}
            disabled={cargando}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${cargando ? "animate-spin" : ""}`} />
            Actualizar
          </button>
        </div>
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
            <tr>
              <th className="py-2.5 px-3">Folio</th>
              <th className="py-2.5 px-3">Empleado</th>
              <th className="py-2.5 px-3">Área</th>
              <th className="py-2.5 px-3">Código</th>
              <th className="py-2.5 px-3">Descripción</th>
              <th className="py-2.5 px-3 text-right">Cant.</th>
              <th className="py-2.5 px-3">Evidencias TG</th>
              <th className="py-2.5 px-3">Hoja Drive</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtrados.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-6 px-3 text-center text-slate-400">
                  {cargando ? "Cargando registros..." : "No hay registros que coincidan."}
                </td>
              </tr>
            ) : (
              filtrados.map((row) => {
                const primerMat = Array.isArray(row.materiales) ? row.materiales[0] : undefined;
                const codigoVisible = row.codigo || primerMat?.cod || "—";
                const descVisible = row.descripcion || primerMat?.desc || "—";
                const cantVisible = row.cantidad ?? primerMat?.cant ?? "—";
                const tgCount = Array.isArray(row.telegram_evidencias)
                  ? row.telegram_evidencias.filter((ev) => ev?.enviado).length
                  : 0;

                return (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                      {row.folio}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {row.empleado_nombre}{" "}
                      {row.empleado_id ? (
                        <span className="text-slate-400">({row.empleado_id})</span>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                      {row.area || "—"}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {codigoVisible}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 max-w-xs truncate" title={descVisible}>
                      {descVisible}
                    </td>
                    <td className="py-2.5 px-3 text-right font-medium text-slate-800 whitespace-nowrap">
                      {cantVisible}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                      {tgCount} enviada(s)
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {row.drive_url ? (
                        <a
                          href={row.drive_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-blue-600 hover:underline text-xs font-medium"
                        >
                          Abrir <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <span className="text-slate-400 text-xs">Sin enlace</span>
                      )}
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