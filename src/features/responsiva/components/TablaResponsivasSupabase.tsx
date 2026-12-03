import { Fragment, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, ExternalLink, FileSpreadsheet, Users, ChevronDown, ChevronUp, UserCheck } from "lucide-react";
import {
  consultarCoResponsablesGuardados,
  consultarResponsivasGuardadas,
  type CoResponsableDb,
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
  const [coResponsables, setCoResponsables] = useState<CoResponsableDb[]>([]);
  const [cargandoLocal, setCargandoLocal] = useState(false);
  const [filtro, setFiltro] = useState("");
  const [filaExpandidaId, setFilaExpandidaId] = useState<number | null>(null);

  const cargar = async () => {
    if (onRecargar) {
      await onRecargar();
    } else {
      setCargandoLocal(true);
      try {
        const rows = await consultarResponsivasGuardadas(500);
        setRegistrosLocales(rows);
      } finally {
        setCargandoLocal(false);
      }
    }
    const coRespRows = await consultarCoResponsablesGuardados(500);
    setCoResponsables(coRespRows);
  };

  useEffect(() => {
    void cargar();
  }, [refreshKey, registrosExternos]);

  const registros = registrosExternos ?? registrosLocales;
  const cargando = cargandoExterno ?? cargandoLocal;

  const coRespPorFolio = useMemo(() => {
    const mapa = new Map<string, CoResponsableDb[]>();
    for (const item of coResponsables) {
      const clave = String(item.folio || "").trim().toUpperCase();
      if (!clave) continue;
      const prev = mapa.get(clave) || [];
      prev.push(item);
      mapa.set(clave, prev);
    }
    return mapa;
  }, [coResponsables]);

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

  const obtenerCoRespDeFila = (fila: RegistroResponsivaDb): CoResponsableDb[] => {
    const folioKey = String(fila.folio || "").trim().toUpperCase();
    const listaFolio = coRespPorFolio.get(folioKey) || [];
    const codFila = String(fila.codigo || "").trim().toUpperCase();
    if (!codFila) return listaFolio;
    const exactos = listaFolio.filter(
      (c) => String(c.codigo || "").trim().toUpperCase() === codFila
    );
    return exactos.length > 0 ? exactos : listaFolio;
  };

  const toggleFila = (id: number) => {
    setFilaExpandidaId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-blue-600" />
            Responsivas en Supabase
          </h2>
          <p className="text-xs text-slate-500">
            Haz clic en cualquier fila para desplegar sus co-responsables justo debajo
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
              <th className="py-2.5 px-3">Co-Resp</th>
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
                const folioKey = String(row.folio || "").trim().toUpperCase();
                const tieneCoResp = (coRespPorFolio.get(folioKey) || []).length > 0;
                const estaExpandida = filaExpandidaId === row.id;
                const coRespDeEstaFila = estaExpandida ? obtenerCoRespDeFila(row) : [];

                return (
                  <Fragment key={row.id}>
                    <tr
                      onClick={() => toggleFila(row.id)}
                      className={`cursor-pointer transition ${
                        estaExpandida ? "bg-blue-50/90" : "hover:bg-slate-50/70"
                      }`}
                    >
                      <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          {estaExpandida ? (
                            <ChevronUp className="w-3.5 h-3.5 text-blue-600" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          {row.folio}
                        </span>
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
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {tieneCoResp ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                            <Users className="w-3 h-3" /> Sí
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">No</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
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

                    {estaExpandida && (
                      <tr className="bg-blue-50/50">
                        <td colSpan={8} className="px-4 py-3 border-t border-blue-100">
                          <div className="bg-white border border-blue-200/80 rounded-lg p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                                <UserCheck className="w-4 h-4 text-blue-600" />
                                Co-responsables de {row.folio}
                                {row.codigo ? ` (${row.codigo})` : ""}
                              </span>
                              <span className="text-slate-500">
                                {coRespDeEstaFila.length} registro(s)
                              </span>
                            </div>

                            {coRespDeEstaFila.length === 0 ? (
                              <p className="text-xs text-slate-500">
                                Sin co-responsables registrados para este folio/código.
                              </p>
                            ) : (
                              <div className="divide-y divide-slate-100 text-xs">
                                {coRespDeEstaFila.map((c) => (
                                  <div
                                    key={c.id}
                                    className="py-1.5 flex flex-wrap items-center justify-between gap-2"
                                  >
                                    <div>
                                      <span className="font-semibold text-slate-800">
                                        {c.empleado_nombre}
                                      </span>{" "}
                                      <span className="text-slate-400">({c.empleado_id})</span>
                                      {c.codigo ? (
                                        <span className="ml-2 font-mono text-blue-700">
                                          [{c.codigo}]
                                        </span>
                                      ) : null}
                                    </div>
                                    <div className="text-slate-500">
                                      {c.momento_firma || "Firma"} · {c.fecha_texto || "Sin fecha"}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}