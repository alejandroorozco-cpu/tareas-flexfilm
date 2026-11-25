import { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { Search, Edit3, CheckCircle2, RotateCcw, History, Download } from 'lucide-react';
import { toast } from 'sonner';
import type { ValeManualRegistro, EstadoVale } from '../types';

interface Props {
  vales: ValeManualRegistro[];
  cargando: boolean;
  busqueda: string;
  setBusqueda: (v: string) => void;
  filtroEstado: EstadoVale | '';
  setFiltroEstado: (v: EstadoVale | '') => void;
  onActualizarComentario: (id: number, comentarios: string) => Promise<void>;
  onCambiarEstado: (id: number, estado: EstadoVale) => Promise<void>;
}

const POR_PAGINA = 25;

function formatearFecha(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' });
}

export function TablaHistorialVales({
  vales,
  cargando,
  busqueda,
  setBusqueda,
  filtroEstado,
  setFiltroEstado,
  onActualizarComentario,
  onCambiarEstado,
}: Props) {
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [textoComentario, setTextoComentario] = useState('');
  const [historialAbiertoId, setHistorialAbiertoId] = useState<number | null>(null);
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    setPagina(1);
  }, [busqueda, filtroEstado, vales.length]);

  const totalPaginas = Math.max(1, Math.ceil(vales.length / POR_PAGINA));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const inicio = (paginaSegura - 1) * POR_PAGINA;
  const valesPagina = vales.slice(inicio, inicio + POR_PAGINA);

  const abrirEdicion = (v: ValeManualRegistro) => {
    setEditandoId(v.id);
    setTextoComentario(v.comentarios || '');
  };

  const guardarEdicion = async (id: number) => {
    await onActualizarComentario(id, textoComentario);
    setEditandoId(null);
  };

  const exportarExcel = () => {
    if (vales.length === 0) {
      toast.warning('No hay vales para exportar');
      return;
    }

    const filas = vales.flatMap((v) => {
      const listaMat = Array.isArray(v.materiales) && v.materiales.length > 0 ? v.materiales : [null];
      return listaMat.map((m) => ({
        'N° Vale': v.numero_vale,
        'No. Empleado': v.numero_empleado,
        Solicitante: v.nombre_empleado,
        Área: v.area,
        Línea: v.linea,
        Organización: v.organizacion,
        Estado: v.estado,
        'Creado Por': v.creado_por || '',
        'Fecha Alta': formatearFecha(v.creado_en),
        'Cerrado Por': v.cerrado_por || '',
        'Fecha Cierre': formatearFecha(v.fecha_cierre),
        Cantidad: m ? m.cantidad : '',
        Unidad: m ? m.unidad : '',
        Código: m ? m.codigo : '',
        Descripción: m ? m.descripcion : '',
        Locación: m?.locacion || '',
        Justificación: m?.justificacion || '',
        Comentarios: v.comentarios || '',
      }));
    });

    const ws = XLSX.utils.json_to_sheet(filas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Vales_Manuales');
    XLSX.writeFile(wb, `Vales_Manuales_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success(`Exportados ${filas.length} renglones a Excel`);
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 md:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-800">
            Historial de Vales Manuales ({vales.length})
          </h3>
          <p className="text-xs text-slate-500">
            Sin borrados · Trazabilidad por usuario de login, cierre y bitácora de auditoría
          </p>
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
            onChange={(e) => setFiltroEstado(e.target.value as EstadoVale | '')}
            className="border rounded-lg px-2.5 py-1.5 text-xs bg-white"
          >
            <option value="">Todos los estatus</option>
            <option value="Abierto">Abierto</option>
            <option value="Cerrado">Cerrado</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar vale, empleado o responsable..."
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
              <th className="p-2.5">Solicitante</th>
              <th className="p-2.5">Área / Línea</th>
              <th className="p-2.5">Materiales</th>
              <th className="p-2.5">Estado</th>
              <th className="p-2.5">Cierre / Responsable</th>
              <th className="p-2.5">Comentarios y Bitácora</th>
              <th className="p-2.5 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {cargando ? (
              <tr>
                <td colSpan={8} className="p-6 text-center text-slate-400">
                  Cargando vales...
                </td>
              </tr>
            ) : valesPagina.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-6 text-center text-slate-400">
                  No hay vales registrados con los filtros actuales
                </td>
              </tr>
            ) : (
              valesPagina.map((v) => {
                const eventos = Array.isArray(v.historial) ? v.historial : [];
                const estaAbiertoHistorial = historialAbiertoId === v.id;

                return (
                  <tr key={v.id} className="hover:bg-slate-50 align-top">
                    <td className="p-2.5 font-mono font-bold text-blue-700 whitespace-nowrap">
                      #{v.numero_vale}
                    </td>
                    <td className="p-2.5">
                      <div className="font-semibold text-slate-800">{v.nombre_empleado}</div>
                      <div className="text-[11px] text-slate-500">ID: {v.numero_empleado}</div>
                      {v.creado_por && (
                        <div className="text-[10px] text-slate-400">Alta: {v.creado_por}</div>
                      )}
                    </td>
                    <td className="p-2.5 text-slate-700 whitespace-nowrap">
                      {v.area} · <span className="font-semibold">{v.linea}</span>
                    </td>
                    <td className="p-2.5">
                      <ul className="space-y-0.5">
                        {(v.materiales || []).map((m, i) => (
                          <li key={m.id || i} className="text-slate-700">
                            <span className="font-semibold">{m.cantidad} {m.unidad}</span> · {m.codigo} — {m.descripcion}
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="p-2.5 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          v.estado === 'Cerrado'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {v.estado}
                      </span>
                    </td>
                    <td className="p-2.5">
                      {v.estado === 'Cerrado' ? (
                        <div className="space-y-0.5">
                          <div className="font-semibold text-slate-800">{v.cerrado_por || 'usuario_login'}</div>
                          <div className="text-[11px] text-slate-500">{formatearFecha(v.fecha_cierre)}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Pendiente de cierre</span>
                      )}
                    </td>
                    <td className="p-2.5 max-w-[260px]">
                      {editandoId === v.id ? (
                        <div className="flex gap-1">
                          <input
                            value={textoComentario}
                            onChange={(e) => setTextoComentario(e.target.value)}
                            className="border rounded px-2 py-1 text-xs w-full"
                          />
                          <button
                            type="button"
                            onClick={() => guardarEdicion(v.id)}
                            className="px-2 py-1 bg-blue-600 text-white rounded text-[11px] font-semibold"
                          >
                            OK
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-600">{v.comentarios || '—'}</span>
                      )}

                      {estaAbiertoHistorial && (
                        <div className="mt-2 p-2 rounded-lg bg-slate-100 border border-slate-200 space-y-1">
                          <div className="text-[11px] font-bold text-slate-700">Bitácora de auditoría</div>
                          {eventos.length === 0 ? (
                            <div className="text-[11px] text-slate-500">Sin eventos registrados</div>
                          ) : (
                            eventos.map((ev) => (
                              <div key={ev.id} className="text-[11px] text-slate-600 border-t border-slate-200 pt-1">
                                <span className="font-semibold text-slate-800">{ev.accion}</span> ·{' '}
                                <span>{ev.usuario}</span> ·{' '}
                                <span className="text-slate-500">{formatearFecha(ev.fecha)}</span>
                                <div className="text-slate-700">{ev.detalle}</div>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </td>
                    <td className="p-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setHistorialAbiertoId(estaAbiertoHistorial ? null : v.id)}
                          className="p-1.5 text-slate-600 hover:bg-slate-100 rounded"
                          title="Ver bitácora de auditoría"
                        >
                          <History className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => abrirEdicion(v)}
                          className="p-1.5 text-slate-600 hover:bg-slate-100 rounded"
                          title="Editar comentario"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {v.estado === 'Abierto' ? (
                          <button
                            type="button"
                            onClick={() => onCambiarEstado(v.id, 'Cerrado')}
                            className="px-2 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[11px] font-semibold hover:bg-emerald-100 inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Cerrar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onCambiarEstado(v.id, 'Abierto')}
                            className="px-2 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded text-[11px] font-semibold hover:bg-amber-100 inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Reabrir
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

      {totalPaginas > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-slate-600">
          <span>
            Mostrando {inicio + 1}–{Math.min(inicio + POR_PAGINA, vales.length)} de {vales.length} vales
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={paginaSegura <= 1}
              onClick={() => setPagina((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 border rounded-lg disabled:opacity-40 bg-white"
            >
              Anterior
            </button>
            <span className="font-semibold">
              Página {paginaSegura} / {totalPaginas}
            </span>
            <button
              type="button"
              disabled={paginaSegura >= totalPaginas}
              onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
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