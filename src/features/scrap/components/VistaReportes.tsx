// src/features/scrap/components/VistaReportes.tsx
import { useState, useEffect } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import ReactECharts from "echarts-for-react";
import { 
  obtenerDatosReporte, 
  type ReporteDiario, 
  type ReporteCodigo,
  type RemisionExcel,
  type TicketExcel
} from "../services/scrapReportes";

export function VistaReportes() {
  const [cargando, setCargando] = useState(true);
  const [datosDiarios, setDatosDiarios] = useState<ReporteDiario[]>([]);
  const [datosCodigos, setDatosCodigos] = useState<ReporteCodigo[]>([]);
  const [remisiones, setRemisiones] = useState<RemisionExcel[]>([]);
  const [tickets, setTickets] = useState<TicketExcel[]>([]);

  useEffect(() => {
    async function cargar() {
      try {
        const data = await obtenerDatosReporte();
        setDatosDiarios(data.diario);
        setDatosCodigos(data.codigos);
        setRemisiones(data.excelData.remisiones);
        setTickets(data.excelData.tickets);
      } catch (e: any) {
        toast.error("Error al cargar datos del reporte: " + (e.message || ""));
      } finally {
        setCargando(false);
      }
    }
    cargar();
  }, []);

  const exportarExcel = () => {
    if (remisiones.length === 0) {
      toast.error("No hay datos para exportar");
      return;
    }

    const wsRemisiones = XLSX.utils.json_to_sheet(remisiones);
    const wsTickets = XLSX.utils.json_to_sheet(tickets);
    const wsDiario = XLSX.utils.json_to_sheet(datosDiarios);
    const wsCodigos = XLSX.utils.json_to_sheet(datosCodigos);

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsRemisiones, "Remisiones");
    XLSX.utils.book_append_sheet(wb, wsTickets, "Tickets Detalle");
    XLSX.utils.book_append_sheet(wb, wsDiario, "Resumen Diario");
    XLSX.utils.book_append_sheet(wb, wsCodigos, "Top Materiales");

    XLSX.writeFile(wb, `Reporte_Scrap_Completo_${new Date().toISOString().split("T")[0]}.xlsx`);
    toast.success("Excel con ingresos descargado");
  };

  if (cargando) {
    return (
      <div className="flex justify-center items-center h-64 text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  const optionBar = {
    tooltip: { 
      trigger: "axis",
      valueFormatter: (value: any) => `$${Number(value).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`
    },
    grid: { left: "3%", right: "4%", bottom: "3%", containLabel: true },
    xAxis: {
      type: "category",
      data: datosDiarios.map((d) => d.dia),
      axisLine: { lineStyle: { color: "#cbd5e1" } },
      axisLabel: { color: "#64748b" },
    },
    yAxis: {
      type: "value",
      splitLine: { lineStyle: { color: "#f1f5f9" } },
      axisLabel: { color: "#64748b" },
    },
    series: [
      {
        name: "Ingreso Estimado",
        type: "bar",
        data: datosDiarios.map((d) => d.ingresos),
        itemStyle: { color: "#16a34a", borderRadius: [4, 4, 0, 0] },
      },
    ],
  };

  const optionPie = {
    tooltip: { 
      trigger: "item", 
      formatter: (params: any) => `${params.name}: $${params.value.toLocaleString("es-MX")} (${params.percent}%)`
    },
    legend: { top: "bottom", textStyle: { color: "#64748b" } },
    series: [
      {
        name: "Ingresos",
        type: "pie",
        radius: ["40%", "70%"],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 6, borderColor: "#fff", borderWidth: 2 },
        label: { show: false, position: "center" },
        emphasis: { label: { show: true, fontSize: 16, fontWeight: "bold" } },
        labelLine: { show: false },
        data: datosCodigos.map((d, i) => ({
          value: d.ingresos,
          name: d.codigo,
          itemStyle: { color: ["#2563eb", "#16a34a", "#ea580c", "#dc2626", "#9333ea"][i % 5] }
        })),
      },
    ],
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Resumen Financiero (Últimos 30 días)</h2>
          <p className="text-sm text-slate-500">Ingresos calculados con precio histórico congelado por ticket</p>
        </div>
        <button
          onClick={exportarExcel}
          className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white font-bold rounded-lg hover:bg-emerald-700 transition"
        >
          <Download className="w-4 h-4" /> Exportar Historial Completo
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="text-sm font-bold text-slate-600 mb-4 uppercase tracking-wider">Ingresos por Día</h3>
          <ReactECharts option={optionBar} style={{ height: "300px", width: "100%" }} />
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="text-sm font-bold text-slate-600 mb-4 uppercase tracking-wider">Top 5 Materiales por Ganancia</h3>
          <ReactECharts option={optionPie} style={{ height: "300px", width: "100%" }} />
        </div>
      </div>
    </div>
  );
}