import { useState, useEffect } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  PointElement,
  LineElement,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';

// Registrar los componentes de Chart.js
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  PointElement,
  LineElement
);

// URL de tu Apps Script (Dashboard)
const GAS_URL = "https://script.google.com/macros/s/AKfycbz6XgRXvDr8azs2JWjzuTTzt0IqkfzVS0q4Wtg3hDEu4ckfn6DG3GzXIQzLZPFzxva-pQ/exec";

export function DashboardGIN() {
  const [data, setData] = useState<any>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    // Aquí conectarías con tu Apps Script para obtener los datos reales
    // Por ahora, usamos datos simulados basados en tu sistema original
    const mockData = {
      total: 150,
      closed: 100,
      open: 50,
      compradores: {
        "FRANCISCO MARQUEZ": { total: 30, closed: 20, open: 10 },
        "URIEL PIEDRA": { total: 25, closed: 15, open: 10 },
        "CARLOS QUEVEDO": { total: 20, closed: 15, open: 5 },
      },
      weeklyCumulative: [
        { week: "2026-W40", opened: 10, closed: 5, open: 5 },
        { week: "2026-W41", opened: 15, closed: 10, open: 5 },
        { week: "2026-W42", opened: 20, closed: 18, open: 2 },
      ],
      motivos: {
        "Falta de factura": { total: 10, open: 5 },
        "Material dañado": { total: 5, open: 2 },
      }
    };
    setData(mockData);
    setCargando(false);
  }, []);

  if (cargando) {
    return <div className="p-8 text-center text-slate-500">Cargando Dashboard GIN...</div>;
  }

  // Configuración de las gráficas
  const chartPieData = {
    labels: ['Cerrados', 'Abiertos'],
    datasets: [{ data: [data.closed, data.open], backgroundColor: ['#34d399', '#f87171'], borderWidth: 0 }],
  };

  const chartBarData = {
    labels: Object.keys(data.compradores),
    datasets: [
      { label: 'Cerrados', data: Object.values(data.compradores).map((c: any) => c.closed), backgroundColor: '#34d399' },
      { label: 'Abiertos', data: Object.values(data.compradores).map((c: any) => c.open), backgroundColor: '#f87171' },
    ],
  };

  const chartLineData = {
    labels: data.weeklyCumulative.map((w: any) => w.week),
    datasets: [
      { label: 'Acumulado Aperturas', data: data.weeklyCumulative.map((w: any) => w.opened), borderColor: '#60a5fa', backgroundColor: 'rgba(96,165,250,.1)', fill: true, tension: 0.3 },
      { label: 'Acumulado Cierres', data: data.weeklyCumulative.map((w: any) => w.closed), borderColor: '#34d399', backgroundColor: 'rgba(52,211,153,.1)', fill: true, tension: 0.3 },
      { label: 'Abiertos', data: data.weeklyCumulative.map((w: any) => w.open), borderColor: '#f87171', backgroundColor: 'rgba(248,113,113,.1)', fill: true, tension: 0.3 },
    ],
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      <h1 className="text-3xl font-bold text-slate-900">📊 Reporte de GINs Pendientes</h1>

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
          <p className="text-sm text-slate-500">Total Pendientes</p>
          <p className="text-3xl font-bold text-blue-600">{data.total}</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
          <p className="text-sm text-slate-500">Cerrados (con GIN)</p>
          <p className="text-3xl font-bold text-green-600">{data.closed}</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
          <p className="text-sm text-slate-500">Abiertos (sin GIN)</p>
          <p className="text-3xl font-bold text-red-600">{data.open}</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
          <p className="text-sm text-slate-500">Compradores</p>
          <p className="text-3xl font-bold text-yellow-600">{Object.keys(data.compradores).length}</p>
        </div>
      </div>

      {/* Gráficas */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold text-slate-700 mb-4">🟢 Cerrados vs 🔴 Abiertos</h3>
          <div className="h-64">
            <Doughnut data={chartPieData} options={{ maintainAspectRatio: false }} />
          </div>
        </div>
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <h3 className="font-semibold text-slate-700 mb-4">Pendientes por Comprador</h3>
          <div className="h-64">
            <Bar data={chartBarData} options={{ maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }} />
          </div>
        </div>
      </div>

      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <h3 className="font-semibold text-slate-700 mb-4">📈 Tendencia Semanal Acumulada</h3>
        <div className="h-80">
          <Line data={chartLineData} options={{ maintainAspectRatio: false }} />
        </div>
      </div>
    </div>
  );
}