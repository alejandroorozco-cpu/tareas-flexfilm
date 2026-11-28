import { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { Search, Edit3, History, Download } from 'lucide-react';
import { toast } from 'sonner';
import type { BitacoraRegistro, EstadoBitacora } from '../types';

interface Props {
registros: BitacoraRegistro[];
cargando: boolean;
busqueda: string;
setBusqueda: (v: string) => void;
filtroEstado: EstadoBitacora | '';
setFiltroEstado: (v: EstadoBitacora | '') => void;
onActualizarComentario: (id: number, comentarios: string) => Promise<void>;
onCambiarEstado: (id: number, estado: EstadoBitacora) => Promise<void>;
soloVisual?: boolean;
totalRegistros?: number;
paginaExterna?: number;
onCambiarPagina?: (p: number | ((prev: number) => number)) => void;
tamanoPaginaServidor?: number;
}

const POR_PAGINA = 25;

function fmtFecha(iso?: string | null): string {
if (!iso) return '—';
const d = new Date(iso);
if (Number.isNaN(d.getTime())) return iso;
return d.toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' });
}

function timestampRegistro(r: BitacoraRegistro): number {
const t = r.creado_en ? new Date(r.creado_en).getTime() : NaN;
if (!Number.isNaN(t)) return t;
return Number(r.id) || 0;
}

export function TablaBitacoraVales({
registros,
cargando,
busqueda,
setBusqueda,
filtroEstado,
setFiltroEstado,
onActualizarComentario,
onCambiarEstado,
soloVisual = false,
totalRegistros,
paginaExterna,
onCambiarPagina,
tamanoPaginaServidor,
}: Props) {
const [editId, setEditId] = useState<number | null>(null);
const [texto, setTexto] = useState('');
const [histId, setHistId] = useState<number | null>(null);
const [cambiandoId, setCambiandoId] = useState<number | null>(null);
const [pagina, setPagina] = useState(1);

const registrosOrdenados = useMemo(() => {
return [...registros].sort((a, b) => {
  const diffFecha = timestampRegistro(b) - timestampRegistro(a);
  if (diffFecha !== 0) return diffFecha;
  return (Number(b.id) || 0) - (Number(a.id) || 0);
});
}, [registros]);

useEffect(() => {
setPagina(1);
}, [busqueda, filtroEstado, registrosOrdenados.length]);

const usarServidor = typeof totalRegistros === 'number' && typeof onCambiarPagina === 'function';
const porPaginaEfectivo = usarServidor ? (tamanoPaginaServidor || POR_PAGINA) : POR_PAGINA;
const totalElementos = usarServidor ? totalRegistros : registrosOrdenados.length;
const hayMasPorLote = usarServidor && visibles.length >= porPaginaEfectivo;
  const totalPaginas = Math.max(1, Math.ceil(totalElementos / porPaginaEfectivo), hayMasPorLote ? paginaSegura + 1 : 1);
const paginaActual = usarServidor ? (paginaExterna || 1) : pagina;
const paginaSegura = Math.min(paginaActual, totalPaginas);
const inicio = (paginaSegura - 1) * porPaginaEfectivo;
const visibles = usarServidor ? registrosOrdenados : registrosOrdenados.slice(inicio, inicio + POR_PAGINA);

const irPagina = (fn: (prev: number) => number) => {
if (usarServidor && onCambiarPagina) {
  onCambiarPagina((prev: number) => Math.min(totalPaginas, Math.max(1, fn(prev))));
} else {
  setPagina((prev: number) => Math.min(totalPaginas, Math.max(1, fn(prev))));
}
};

const handleToggleEstado = async (r: BitacoraRegistro) => {
if (cambiandoId === r.id) return;
const siguienteEstado: EstadoBitacora = r.descontado ? 'Pendiente' : 'Atendido';
setCambiandoId(r.id);
try {
  await onCambiarEstado(r.id, siguienteEstado);
} catch (e) {
  toast.error(e instanceof Error ? e.message : 'No se pudo cambiar el estado de surtido');
} finally {
  setCambiandoId(null);
}
};

const exportarExcel = () => {
if (registrosOrdenados.length === 0) {
  toast.warning('No hay registros de bitácora para exportar');
  return;
}
const filas = registrosOrdenados.map((r) => ({
  Surtido: r.descontado ? 'Atendido' : 'Pendiente',
  'Número de Vale': r.numero_vale,
  'Número de Empleado': r.numero_empleado,
  Nombre: r.nombre_empleado,
  Fecha: fmtFecha(r.creado_en),
  Línea: r.linea,
  Área: r.area,
  ORG: r.organizacion,
  Estado: r.estado,
  'Surtido Por': r.cerrado_por || '',
  'Fecha Surtido': fmtFecha(r.fecha_cierre),
  Comentarios: r.comentarios || '',
}));
const ws = XLSX.utils.json_to_sheet(filas);
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'Bitacora_Vales');
XLSX.writeFile(wb, `Bitacora_Vales_${new Date().toISOString().slice(0, 10)}.xlsx`);
toast.success(`Exportados ${filas.length} registros a Excel`);
};

return (
<div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 md:p-6 space-y-4">
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h3 className="text-base font-bold text-slate-800">Bitácora de Vales ({totalElementos})</h3>
    </div>

    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={exportarExcel}
        className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 inline-flex items-center gap-1.5"
      >
        <Download className="w-3.5 h-3.5" />
        Exportar Excel
      </button>

      <select
        value={filtroEstado}
        onChange={(e) => setFiltroEstado(e.target.value as EstadoBitacora | '')}
        className="border rounded-lg px-2.5 py-1.5 text-xs bg-white"
      >
        <option value="">Todos</option>
        <option value="Pendiente">Pendiente</option>
        <option value="Atendido">Atendido</option>
      </select>

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar vale, empleado, área..."
          className="border rounded-lg pl-8 pr-3 py-1.5 text-xs w-60"
        />
      </div>
    </div>
  </div>

  <div className="overflow-x-auto">
    <table className="w-full text-xs text-left">
      <thead className="bg-slate-50 text-slate-600 border-b">
        <tr>
          <th className="p-2.5">Vale</th>
          <th className="p-2.5">Empleado</th>
          <th className="p-2.5">Fecha</th>
          <th className="p-2.5">Línea / Área / ORG</th>
          <th className="p-2.5">Surtido</th>
          <th className="p-2.5">Responsable</th>
          <th className="p-2.5">Comentarios y Bitácora</th>
          <th className="p-2.5 text-right">Acciones</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {cargando ? (
          <tr>
            <td colSpan={8} className="p-6 text-center text-slate-400">Cargando bitácora...</td>
          </tr>
        ) : visibles.length === 0 ? (
          <tr>
            <td colSpan={8} className="p-6 text-center text-slate-400">Sin registros en bitácora</td>
          </tr>
        ) : (
          visibles.map((r) => {
            const eventos = Array.isArray(r.historial) ? r.historial : [];
            const verHist = histId === r.id;
            const estaAtendido = Boolean(r.descontado);
            const ocupado = cambiandoId === r.id;

            return (
              <tr key={r.id} className="hover:bg-slate-50 align-top">
                <td className="p-2.5 font-mono font-bold text-blue-700 whitespace-nowrap">#{r.numero_vale}</td>
                <td className="p-2.5">
                  <div className="font-semibold text-slate-800">{r.nombre_empleado}</div>
                  <div className="text-[11px] text-slate-500">ID: {r.numero_empleado}</div>
                </td>
                <td className="p-2.5 text-slate-600 whitespace-nowrap">{fmtFecha(r.creado_en)}</td>
                <td className="p-2.5 text-slate-700">
                  <div className="font-semibold">{r.linea} · {r.area}</div>
                  <div className="text-[11px] text-slate-500">{r.organizacion}</div>
                </td>
                <td className="p-2.5 whitespace-nowrap">
                  {soloVisual ? (
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold ${
                        estaAtendido ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {estaAtendido ? 'Atendido' : 'Pendiente'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={estaAtendido}
                      disabled={ocupado}
                      onClick={() => handleToggleEstado(r)}
                      className="inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                      title={estaAtendido ? 'Cambiar a Pendiente' : 'Marcar como Atendido'}
                    >
                      <span
                        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                          estaAtendido ? 'bg-emerald-600' : 'bg-amber-400'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform mt-0.5 ${
                            estaAtendido ? 'translate-x-4' : 'translate-x-0.5'
                          }`}
                        />
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          estaAtendido ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {estaAtendido ? 'Atendido' : 'Pendiente'}
                      </span>
                    </button>
                  )}
                </td>
                <td className="p-2.5">
                  {estaAtendido ? (
                    <div>
                      <div className="font-semibold text-slate-800">{r.cerrado_por || 'usuario_login'}</div>
                      <div className="text-[11px] text-slate-500">{fmtFecha(r.fecha_cierre)}</div>
                    </div>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="p-2.5 max-w-[260px]">
                  {editId === r.id ? (
                    <div className="flex gap-1">
                      <input
                        value={texto}
                        onChange={(e) => setTexto(e.target.value)}
                        className="border rounded px-2 py-1 text-xs w-full"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await onActualizarComentario(r.id, texto);
                            setEditId(null);
                          } catch (e) {
                            toast.error(e instanceof Error ? e.message : 'Error al actualizar comentario');
                          }
                        }}
                        className="px-2 py-1 bg-blue-600 text-white rounded text-[11px] font-semibold"
                      >
                        OK
                      </button>
                    </div>
                  ) : (
                    <span className="text-slate-600">{r.comentarios || '—'}</span>
                  )}

                  {verHist && (
                    <div className="mt-2 p-2 rounded-lg bg-slate-100 border border-slate-200 space-y-1">
                      <div className="text-[11px] font-bold text-slate-700">Bitácora de auditoría</div>
                      {eventos.map((ev) => (
                        <div key={ev.id} className="text-[11px] text-slate-600 border-t border-slate-200 pt-1">
                          <span className="font-semibold text-slate-800">{ev.accion}</span> ·{' '}
                          <span>{ev.usuario}</span> ·{' '}
                          <span className="text-slate-500">{fmtFecha(ev.fecha)}</span>
                          <div className="text-slate-700">{ev.detalle}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </td>
                <td className="p-2.5 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setHistId(verHist ? null : r.id)}
                      className="p-1.5 text-slate-600 hover:bg-slate-100 rounded"
                      title="Ver historial"
                    >
                      <History className="w-3.5 h-3.5" />
                    </button>
                    {!soloVisual && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditId(r.id);
                          setTexto(r.comentarios || '');
                        }}
                        className="p-1.5 text-slate-600 hover:bg-slate-100 rounded"
                        title="Editar comentario"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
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

  {(totalPaginas > 1 || paginaSegura > 1 || hayMasPorLote) && (
    <div className="flex items-center justify-between pt-2 text-xs text-slate-600">
      <span>Mostrando {totalElementos === 0 ? 0 : inicio + 1}–{Math.min(inicio + visibles.length, totalElementos)} de {totalElementos}</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={paginaSegura <= 1}
          onClick={() => irPagina((p) => p - 1)}
          className="px-2.5 py-1 border rounded-lg disabled:opacity-40 bg-white"
        >
          Anterior
        </button>
        <span className="font-semibold">Página {paginaSegura} / {totalPaginas}</span>
        <button
          type="button"
          disabled={usarServidor ? (!hayMasPorLote && paginaSegura >= totalPaginas) : (paginaSegura >= totalPaginas)}
          onClick={() => { if (usarServidor) { onCambiarPagina && onCambiarPagina((prev: number) => prev + 1); } else { irPagina((p) => p + 1); } }}
          className="px-2.5 py-1 border rounded-lg disabled:opacity-40 bg-white"
        >
          Siguiente
        </button>
      </div>
    </div>
  )}
</div>
);
}