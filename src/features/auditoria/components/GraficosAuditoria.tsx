import { 
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, 
  BarChart, Bar, XAxis, YAxis 
} from 'recharts';
import type { ResumenAuditoria } from '../types';

export function GraficosAuditoria({ resumen }: { resumen: ResumenAuditoria }) {
  // Preparamos los datos para Recharts
  const datosEstados = [
    { name: 'Completado', value: resumen.completados, color: '#28a745' },
    { name: 'En progreso', value: resumen.enProgreso, color: '#ffc107' },
    { name: 'Pendiente', value: resumen.pendientes, color: '#fd7e14' },
    { name: 'En espera/Cancelado', value: resumen.enEspera, color: '#6c757d' },
  ].filter(d => d.value > 0); // Opcional: ocultar los que están en 0

  const datosAreas = Object.keys(resumen.porArea || {}).map(area => ({
    name: area.length > 15 ? area.substring(0, 15) + '…' : area,
    avance: resumen.porArea[area].avancePromedio
  }));

  const datosResps = Object.keys(resumen.porResponsable || {}).map(resp => ({
    name: resp.length > 12 ? resp.substring(0, 12) + '…' : resp,
    avance: resumen.porResponsable[resp].avancePromedio
  }));

  const datosGlobal = [
    { name: 'Avance', value: resumen.avancePromedio },
    { name: 'Restante', value: 100 - resumen.avancePromedio },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
      
      {/* Gráfica 1 - Distribución por Estado */}
      <div className="bg-white p-4 rounded-xl shadow-sm">
        <h3 className="text-sm font-semibold text-slate-700 mb-4">Distribución por Estado</h3>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie 
                data={datosEstados} 
                dataKey="value" 
                nameKey="name" 
                cx="50%" cy="50%" 
                innerRadius={50} outerRadius={70} 
                paddingAngle={2}
                animationDuration={1500}
                animationBegin={0}
              >
                {datosEstados.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Gráfica 2 - Avance por Área */}
      <div className="bg-white p-4 rounded-xl shadow-sm">
        <h3 className="text-sm font-semibold text-slate-700 mb-4">Avance por Área</h3>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={datosAreas} layout="vertical" margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <XAxis type="number" domain={[0, 100]} hide />
              <YAxis dataKey="name" type="category" width={70} tick={{fontSize: 10}} />
              <Tooltip formatter={(value) => `${value}%`} />
              <Bar 
                dataKey="avance" 
                fill="#3b82f6" 
                radius={[0, 4, 4, 0]} 
                barSize={20} 
                animationDuration={1500}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Gráfica 3 - Avance por Responsable */}
      <div className="bg-white p-4 rounded-xl shadow-sm">
        <h3 className="text-sm font-semibold text-slate-700 mb-4">Avance por Responsable</h3>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={datosResps} margin={{ top: 5, right: 5, left: -20, bottom: 25 }}>
              <XAxis dataKey="name" tick={{fontSize: 9}} angle={-45} textAnchor="end" interval={0} />
              <YAxis domain={[0, 100]} tick={{fontSize: 10}} />
              <Tooltip formatter={(value) => `${value}%`} />
              <Bar 
                dataKey="avance" 
                fill="#1e3a8a" 
                radius={[4, 4, 0, 0]} 
                barSize={15} 
                animationDuration={1500}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Gráfica 4 - % Avance Global */}
      <div className="bg-white p-4 rounded-xl shadow-sm">
        <h3 className="text-sm font-semibold text-slate-700 mb-4">% Avance Global</h3>
        <div className="h-56 relative flex items-center justify-center">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie 
                data={datosGlobal} 
                dataKey="value" 
                cx="50%" cy="50%" 
                innerRadius={60} outerRadius={80} 
                startAngle={90} endAngle={-270} 
                stroke="none"
                animationDuration={2000}
              >
                <Cell fill="#22c55e" />
                <Cell fill="#e5e7eb" />
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-2xl font-bold text-slate-800">{resumen.avancePromedio}%</span>
            <span className="text-[10px] text-slate-500">Avance global</span>
          </div>
        </div>
      </div>
    </div>
  );
}