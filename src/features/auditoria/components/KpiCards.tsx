import type { ResumenAuditoria } from '../types';

export function KpiCards({ resumen }: { resumen: ResumenAuditoria }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-3 mb-6">
      <div className="bg-white p-4 rounded-xl shadow-sm border-t-4 border-blue-600 text-center">
        <div className="text-2xl font-bold text-blue-600">{resumen.total}</div>
        <div className="text-xs text-slate-500 mt-1">Total Acciones</div>
      </div>
      <div className="bg-white p-4 rounded-xl shadow-sm border-t-4 border-green-500 text-center">
        <div className="text-2xl font-bold text-green-600">{resumen.completados}</div>
        <div className="text-xs text-slate-500 mt-1">Cumplen ({resumen.porcentajeCompletado}%)</div>
      </div>
      <div className="bg-white p-4 rounded-xl shadow-sm border-t-4 border-yellow-400 text-center">
        <div className="text-2xl font-bold text-yellow-600">{resumen.enProgreso}</div>
        <div className="text-xs text-slate-500 mt-1">En Progreso</div>
      </div>
      <div className="bg-white p-4 rounded-xl shadow-sm border-t-4 border-orange-400 text-center">
        <div className="text-2xl font-bold text-orange-500">{resumen.pendientes}</div>
        <div className="text-xs text-slate-500 mt-1">Pendientes</div>
      </div>
      <div className="bg-white p-4 rounded-xl shadow-sm border-t-4 border-amber-500 text-center">
        <div className="text-2xl font-bold text-amber-600">{resumen.porVencer}</div>
        <div className="text-xs text-slate-500 mt-1">Por Vencer (7d)</div>
      </div>
      <div className="bg-white p-4 rounded-xl shadow-sm border-t-4 border-teal-500 text-center">
        <div className="text-2xl font-bold text-teal-600">{resumen.avancePromedio}%</div>
        <div className="text-xs text-slate-500 mt-1">Avance Promedio</div>
      </div>
      <div className="bg-white p-4 rounded-xl shadow-sm border-t-4 border-red-500 text-center">
        <div className="text-2xl font-bold text-red-600">{resumen.atrasados}</div>
        <div className="text-xs text-slate-500 mt-1">Vencidas / Atrasadas</div>
      </div>
    </div>
  );
}