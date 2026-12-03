import { useEffect, useMemo, useState } from "react";
import {
  RefreshCw,
  Search,
  ExternalLink,
  FileSpreadsheet,
  Users,
  X,
  UserCheck,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import {
  consultarCoResponsablesGuardados,
  consultarResponsivasGuardadas,
  imprimirRegistroResponsiva,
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
  const [seleccionado, setSeleccionado] = useState<RegistroResponsivaDb | null>(null);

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

  const coRespSeleccionado = useMemo(() => {
    if (!seleccionado) return [];
    const folioKey = String(seleccionado.folio || "").trim().toUpperCase();
    const listaFolio = coRespPorFolio.get(folioKey) || [];
    const codFila = String(seleccionado.codigo || "").trim().toUpperCase();
    if (!codFila) return listaFolio;
    const exactos = listaFolio.filter(
      (c) => String(c.codigo || "").trim().toUpperCase() === codFila
    );
    return exactos.length > 0 ? exactos : listaFolio;
  }, [seleccionado, coRespPorFolio]);

  const handleImprimir = async (reg: RegistroResponsivaDb) => {
    try {
      await imprimirRegistroResponsiva(reg);
    } catch (e) {
      toast.error((e as Error).message || "No se pudo preparar la impresión");
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-blue-600" />
            Responsivas en Supabase ({filtrados.length})
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              placeholder="Buscar folio, empleado o código..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            type="button"
            onClick={() => void cargar()}
            disabled={cargando}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${cargando ? "animate-spin" : ""}`} />
            Actualizar
          </button>
        </div>
      </div>

      {seleccionado && (
        <div className="border border-blue-200 bg-blue-50/50 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-blue-700" />
              <span className="text-sm font-semibold text-slate-800">
                Folio {seleccionado.folio} — {seleccionado.empleado_nombre} (
                {seleccionado.empleado_id})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleImprimir(seleccionado)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir
              </button>
              <button
                type="button"
                onClick={() => setSeleccionado(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-white hover:text-slate-800"
                title="Cerrar detalle"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="bg-white rounded-lg border border-slate-200 p-2.5">
              <div className="text-slate-400 font-medium">Área / Línea</div>
              <div className="text-slate-800 font-semibold mt-0.5">
                {seleccionado.area || "—"} · {seleccionado.linea || "—"}
              </div>
            </div>
            <div className="bg-white rounded-lg border border-slate-200 p-2.5">
              <div className="text-slate-400 font-medium">Código / Material</div>
              <div className="text-slate-800 font-semibold mt-0.5">
                {seleccionado.codigo || "—"} · {seleccionado.descripcion || "—"}
              </div>
            </div>
            <div className="bg-white rounded-lg border border-slate-200 p-2.5">
              <div className="text-slate-400 font-medium">Co-Responsables</div>
              <div className="text-slate-800 font-semibold mt-0.5">
                {coRespSeleccionado.length > 0
                  ? `${coRespSeleccionado.length} registrado(s)`
                  : "Sin co-responsable"}
              </div>
            </div>
          </div>

          {(seleccionado.firma_base64 || seleccionado.firma_url) && (
            <div className="bg-white rounded-lg border border-slate-200 p-3">
              <div className="text-xs font-semibold text-slate-600 mb-1.5">
                Firma del Responsable
              </div>
              <img
                src={seleccionado.firma_base64 || seleccionado.firma_url || ""}
                alt={`Firma ${seleccionado.folio}`}
                className="max-h-24 object-contain"
              />
            </div>
          )}

          {coRespSeleccionado.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-blue-600" />
                Detalle de Co-Responsables
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {coRespSeleccionado.map((co) => (
                  <div
                    key={co.id}
                    className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-semibold text-slate-800">
                        {co.empleado_nombre} ({co.empleado_id})
                      </div>
                      <div className="text-slate-500">
                        {co.momento_firma || "Co-responsable"} · {co.fecha_texto || ""}
                      </div>
                    </div>
                    {co.codigo && (
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {co.codigo}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
            <tr>
              <th className="px-3 py-2.5 text-left font-semibold">Folio</th>
              <th className="px-3 py-2.5 text-left font-semibold">Empleado</th>
              <th className="px-3 py-2.5 text-left font-semibold">Área</th>
              <th className="px-3 py-2.5 text-left font-semibold">Código / Desc</th>
              <th className="px-3 py-2.5 text-left font-semibold">Co-Resp.</th>
              <th className="px-3 py-2.5 text-left font-semibold">Imprimir / Hoja</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {filtrados.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  {cargando ? "Cargando registros..." : "No hay responsivas guardadas"}
                </td>
              </tr>
            ) : (
              filtrados.map((r) => {
                const folioKey = String(r.folio || "").trim().toUpperCase();
                const listaFolio = coRespPorFolio.get(folioKey) || [];
                const codFila = String(r.codigo || "").trim().toUpperCase();
                const coRespFila = codFila
                  ? listaFolio.filter(
                      (c) => String(c.codigo || "").trim().toUpperCase() === codFila
                    )
                  : listaFolio;
                const cantCoResp = coRespFila.length > 0 ? coRespFila.length : listaFolio.length;
                const primerCo = (coRespFila[0] || listaFolio[0]) as CoResponsableDb | undefined;
                const isSelected = seleccionado?.id === r.id;

                return (
                  <tr
                    key={r.id}
                    onClick={() => setSeleccionado(isSelected ? null : r)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? "bg-blue-50/70" : "hover:bg-slate-50"
                    }`}
                  >
                    <td className="px-3 py-2.5 font-mono font-semibold text-blue-700 whitespace-nowrap">
                      {r.folio}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="font-medium text-slate-800">{r.empleado_nombre}</div>
                      <div className="text-xs text-slate-400">{r.empleado_id}</div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                      {r.area || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700 max-w-xs truncate">
                      <span className="font-mono text-xs font-medium">{r.codigo}</span>
                      {r.descripcion ? ` — ${r.descripcion}` : ""}
                    </td>
                    <td
                      className="px-3 py-2.5 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {cantCoResp > 0 ? (
                        <button
                          type="button"
                          onClick={() => setSeleccionado(r)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                          title={
                            primerCo
                              ? `${primerCo.empleado_nombre} (${primerCo.empleado_id})`
                              : "Ver co-responsable"
                          }
                        >
                          <Users className="w-3 h-3" />
                          {primerCo ? primerCo.empleado_nombre : `${cantCoResp}`}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td
                      className="px-3 py-2.5 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleImprimir(r)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold border border-blue-200"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Imprimir
                        </button>
                        {(r.drive_url || r.formato_firmado_url) && (
                          <a
                            href={r.drive_url || r.formato_firmado_url || "#"}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:underline"
                          >
                            Drive
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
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