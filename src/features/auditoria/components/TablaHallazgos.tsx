import type { Hallazgo, FiltrosAuditoria, EstadoHallazgo } from '../types';
import { ESTADOS } from '../lib/constants';

interface Props {
  hallazgos: Hallazgo[];
  filtros: FiltrosAuditoria;
  setFiltros: (f: FiltrosAuditoria) => void;
  onEditar: (id: number) => void;
}

// Mapa de colores para los chips basados en las gráficas
const COLORES_CHIP: Record<EstadoHallazgo, string> = {
  'Completado':   'bg-[#28a745] text-white',
  'En progreso':  'bg-[#ffc107] text-slate-900',
  'Pendiente':    'bg-[#fd7e14] text-white',
  'En espera':    'bg-[#6c757d] text-white',
  'Cancelado':    'bg-[#dc3545] text-white',
};

export function TablaHallazgos({ hallazgos, filtros, setFiltros, onEditar }: Props) {
  const areas = [...new Set(hallazgos.map(h => h.area))].sort();

  return (
    <div className="bg-white rounded-xl shadow-sm p-4">
      <div className="flex flex-wrap gap-2 mb-4 items-center justify-between">
        <h3 className="font-semibold text-slate-700">Detalle de Hallazgos</h3>
        <div className="flex gap-2 flex-wrap">
          <select className="border rounded px-2 py-1 text-sm" value={filtros.estado || ''} onChange={e => setFiltros({ ...filtros, estado: e.target.value as any })}>
            <option value="">Todos los estados</option>
            {ESTADOS.map((e: string) => <option key={e} value={e}>{e}</option>)}
          </select>
          <select className="border rounded px-2 py-1 text-sm" value={filtros.area || ''} onChange={e => setFiltros({ ...filtros, area: e.target.value })}>
            <option value="">Todas las áreas</option>
            {areas.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <input type="text" placeholder="Buscar..." className="border rounded px-2 py-1 text-sm w-40" value={filtros.texto || ''} onChange={e => setFiltros({ ...filtros, texto: e.target.value })} />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-slate-600 font-medium border-b">
            <tr>
              <th className="p-3">ID</th>
              <th className="p-3">Área</th>
              <th className="p-3">Acción</th>
              <th className="p-3">Responsable</th>
              <th className="p-3">Fecha</th>
              <th className="p-3">Estado</th>
              <th className="p-3">%</th>
              <th className="p-3 text-center">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {hallazgos.map(h => (
              <tr key={h.id} className="border-b hover:bg-slate-50">
                <td className="p-3 font-medium">{h.id_original || h.id}</td>
                <td className="p-3">{h.area}</td>
                <td className="p-3 min-w-[250px] max-w-[400px] whitespace-normal break-words text-sm text-slate-700">{h.accion}</td>
                <td className="p-3">{h.responsable || '-'}</td>
                <td className="p-3">{h.fecha_compromiso || '-'}</td>
                <td className="p-3">
                  <span className={`px-2 py-1 rounded-full text-xs font-semibold ${COLORES_CHIP[h.estado as EstadoHallazgo] || 'bg-slate-100'}`}>
                    {h.estado}
                  </span>
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    <div className="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-600" style={{ width: h.avance + '%' }}></div>
                    </div>
                    <span>{h.avance}%</span>
                  </div>
                </td>
                <td className="p-3 text-center">
                  <button onClick={() => onEditar(h.id)} className="text-blue-600 hover:underline text-xs">Editar</button>
                </td>
              </tr>
            ))}
            {hallazgos.length === 0 && (
              <tr><td colSpan={8} className="p-4 text-center text-slate-500">No hay hallazgos</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}