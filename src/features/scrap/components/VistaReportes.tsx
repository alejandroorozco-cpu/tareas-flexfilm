// src/features/scrap/components/VistaReportes.tsx
import { useState, useEffect, useMemo } from "react";
import { Download, Loader2, Link2 } from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import ReactECharts from "echarts-for-react";
import {
  obtenerDatosReporte,
  type ReporteDiario,
  type ReporteCodigo,
} from "../services/scrapReportes";
import {
  listarPlanDiario,
  listarRemisionesHistorial,
  listarTodosTicketsBascula,
} from "../services/scrapService";
import type { PlanDiarioItem, RemisionHistorial, TicketBascula } from "../types";

function hoyISO(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
}

function haceNDiasISO(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return d.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
}

export function VistaReportes() {
  const [cargando, setCargando] = useState(true);
  const [exportando, setExportando] = useState(false);
  const [datosDiarios, setDatosDiarios] = useState<ReporteDiario[]>([]);
  const [datosCodigos, setDatosCodigos] = useState<ReporteCodigo[]>([]);

  const [fechaDesdeExport, setFechaDesdeExport] = useState<string>(haceNDiasISO(30));
  const [fechaHastaExport, setFechaHastaExport] = useState<string>(hoyISO());

  const [planesRecientes, setPlanesRecientes] = useState<PlanDiarioItem[]>([]);
  const [remisionesRecientes, setRemisionesRecientes] = useState<RemisionHistorial[]>([]);
  const [ticketsBascula, setTicketsBascula] = useState<TicketBascula[]>([]);
  const [fechaDashboard, setFechaDashboard] = useState<string>(hoyISO());

  useEffect(() => {
    async function cargar() {
      try {
        const desde = haceNDiasISO(15);

        const [data, planes, remsHist, ticketsBasc] = await Promise.all([
          obtenerDatosReporte(),
          listarPlanDiario(desde),
          listarRemisionesHistorial(200),
          listarTodosTicketsBascula(250),
        ]);

        setDatosDiarios(data.diario);
        setDatosCodigos(data.codigos);
        setPlanesRecientes(planes);
        setRemisionesRecientes(remsHist);
        setTicketsBascula(ticketsBasc);
      } catch (e: any) {
        toast.error("Error al cargar datos del reporte: " + (e.message || ""));
      } finally {
        setCargando(false);
      }
    }
    void cargar();
  }, []);

  const exportarExcel = async () => {
    if (fechaDesdeExport && fechaHastaExport && fechaDesdeExport > fechaHastaExport) {
      toast.error("La fecha 'Desde' no puede ser mayor que la fecha 'Hasta'");
      return;
    }

    setExportando(true);
    try {
      const data = await obtenerDatosReporte({
        fechaDesde: fechaDesdeExport || undefined,
        fechaHasta: fechaHastaExport || undefined,
      });

      const filasCombinadas = data.excelData.combinados;
      if (filasCombinadas.length === 0) {
        toast.error("No hay remisiones con tickets en el rango de fechas seleccionado");
        return;
      }

      const wsUnica = XLSX.utils.json_to_sheet(filasCombinadas);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, wsUnica, "Remisiones y Tickets");

      const rangoNombre =
        fechaDesdeExport && fechaHastaExport
          ? `${fechaDesdeExport}_a_${fechaHastaExport}`
          : hoyISO();

      XLSX.writeFile(wb, `Reporte_Scrap_Remisiones_Tickets_${rangoNombre}.xlsx`);
      toast.success("Excel descargado en una sola pestaña con tipo de operación");
    } catch (e: any) {
      toast.error("Error al exportar el reporte: " + (e.message || ""));
    } finally {
      setExportando(false);
    }
  };

  const planesDelDiaSeleccionado = useMemo(
    () => planesRecientes.filter((p) => p.fecha_plan === fechaDashboard),
    [planesRecientes, fechaDashboard]
  );

  const serieUltimos10Dias = useMemo(() => {
    const dias: {
      fecha: string;
      etiqueta: string;
      unidadesPedidas: number;
      unidadesCumplidas: number;
      kgRetirados: number;
      pctCumplimiento: number;
    }[] = [];

    for (let i = 9; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
      const etiqueta = d.toLocaleDateString("es-MX", {
        day: "2-digit",
        month: "short",
        timeZone: "America/Mexico_City",
      });

      const planesDia = planesRecientes.filter((p) => p.fecha_plan === iso && p.estado !== "CANCELADO");
      const unidadesPedidas = planesDia.reduce((s, p) => s + (Number(p.cantidad_unidades) || 1), 0);
      const unidadesCumplidas = planesDia.reduce((s, p) => {
        const u = Number(p.cantidad_unidades) || 1;
        if (p.estado === "CUMPLIDO") return s + u;
        if (p.estado === "PARCIAL") return s + u * 0.5;
        return s;
      }, 0);

      const kgRemisiones = remisionesRecientes
        .filter((r) => new Date(r.creado_en).toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" }) === iso)
        .reduce((s, r) => s + (Number(r.peso_neto_total) || 0), 0);

      const kgTicketsPendientes = ticketsBascula
        .filter((t) => t.fecha_pesaje === iso && t.estado === "PENDIENTE")
        .reduce((s, t) => s + (Number(t.peso_neto) || 0), 0);

      const kgRetirados = kgRemisiones + kgTicketsPendientes;
      const pctCumplimiento =
        unidadesPedidas > 0 ? Math.round((unidadesCumplidas / unidadesPedidas) * 100) : kgRetirados > 0 ? 100 : 0;

      dias.push({
        fecha: iso,
        etiqueta,
        unidadesPedidas,
        unidadesCumplidas,
        kgRetirados,
        pctCumplimiento,
      });
    }
    return dias;
  }, [planesRecientes, remisionesRecientes, ticketsBascula]);

  const resumenKpis = useMemo(() => {
    const pedidasHoy = planesDelDiaSeleccionado
      .filter((p) => p.estado !== "CANCELADO")
      .reduce((s, p) => s + (Number(p.cantidad_unidades) || 1), 0);
    const cumplidasHoy = planesDelDiaSeleccionado.reduce((s, p) => {
      const u = Number(p.cantidad_unidades) || 1;
      if (p.estado === "CUMPLIDO") return s + u;
      if (p.estado === "PARCIAL") return s + u * 0.5;
      return s;
    }, 0);
    const pctHoy = pedidasHoy > 0 ? Math.round((cumplidasHoy / pedidasHoy) * 100) : 0;

    const kgTotal10d = serieUltimos10Dias.reduce((s, d) => s + d.kgRetirados, 0);
    const kgHoy = serieUltimos10Dias.find((d) => d.fecha === fechaDashboard)?.kgRetirados || 0;

    return { pedidasHoy, cumplidasHoy, pctHoy, kgTotal10d, kgHoy };
  }, [planesDelDiaSeleccionado, serieUltimos10Dias, fechaDashboard]);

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
      valueFormatter: (value: any) => `$${Number(value).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`,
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
      formatter: (params: any) => `${params.name}: $${params.value.toLocaleString("es-MX")} (${params.percent}%)`,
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
          itemStyle: { color: ["#2563eb", "#16a34a", "#ea580c", "#dc2626", "#9333ea"][i % 5] },
        })),
      },
    ],
  };

  const optionCumplimiento = {
    tooltip: {
      trigger: "axis",
      formatter: (params: any) => {
        const idx = params[0]?.dataIndex ?? 0;
        const item = serieUltimos10Dias[idx];
        if (!item) return "";
        return `<b>${item.fecha}</b><br/>Cumplimiento: <b>${item.pctCumplimiento}%</b> (${item.unidadesCumplidas}/${item.unidadesPedidas} unidades)`;
      },
    },
    grid: { left: "3%", right: "4%", bottom: "3%", containLabel: true },
    xAxis: {
      type: "category",
      data: serieUltimos10Dias.map((d) => d.etiqueta),
      axisLine: { lineStyle: { color: "#cbd5e1" } },
      axisLabel: { color: "#64748b" },
    },
    yAxis: {
      type: "value",
      max: 100,
      splitLine: { lineStyle: { color: "#f1f5f9" } },
      axisLabel: { color: "#64748b", formatter: "{value}%" },
    },
    series: [
      {
        name: "% Cumplimiento",
        type: "bar",
        data: serieUltimos10Dias.map((d) => ({
          value: d.pctCumplimiento,
          itemStyle: {
            color:
              d.unidadesPedidas === 0 && d.kgRetirados === 0
                ? "#cbd5e1"
                : d.pctCumplimiento >= 90
                ? "#10b981"
                : d.pctCumplimiento >= 60
                ? "#f59e0b"
                : "#ef4444",
            borderRadius: [4, 4, 0, 0],
          },
        })),
      },
    ],
  };

  const optionKgRetirados = {
    tooltip: {
      trigger: "axis",
      valueFormatter: (value: any) => `${Number(value).toLocaleString("es-MX", { maximumFractionDigits: 2 })} Kg`,
    },
    grid: { left: "3%", right: "4%", bottom: "3%", containLabel: true },
    xAxis: {
      type: "category",
      data: serieUltimos10Dias.map((d) => d.etiqueta),
      axisLine: { lineStyle: { color: "#cbd5e1" } },
      axisLabel: { color: "#64748b" },
    },
    yAxis: {
      type: "value",
      splitLine: { lineStyle: { color: "#f1f5f9" } },
      axisLabel: {
        color: "#64748b",
        formatter: (val: number) => (val >= 1000 ? `${(val / 1000).toFixed(1)}t` : `${val}kg`),
      },
    },
    series: [
      {
        name: "Kg Retirados",
        type: "bar",
        data: serieUltimos10Dias.map((d) => d.kgRetirados),
        itemStyle: { color: "#2563eb", borderRadius: [4, 4, 0, 0] },
      },
    ],
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:justify-between xl:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Resumen Financiero (Últimos 30 días)</h2>
          <p className="text-sm text-slate-500">Ingresos calculados con precio histórico congelado por ticket</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs">
            <span className="font-semibold text-slate-600">Desde:</span>
            <input
              type="date"
              value={fechaDesdeExport}
              onChange={(e) => setFechaDesdeExport(e.target.value)}
              className="bg-white border border-slate-300 rounded px-2 py-1 text-xs font-semibold text-slate-800"
            />
            <span className="font-semibold text-slate-600">Hasta:</span>
            <input
              type="date"
              value={fechaHastaExport}
              onChange={(e) => setFechaHastaExport(e.target.value)}
              className="bg-white border border-slate-300 rounded px-2 py-1 text-xs font-semibold text-slate-800"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              const url = `${window.location.origin}/manifiestos-scrap`;
              navigator.clipboard.writeText(url);
              toast.success("Liga para Depto. de Manifiestos copiada: " + url);
            }}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-slate-800 text-white font-bold rounded-lg hover:bg-slate-700 transition"
          >
            <Link2 className="w-4 h-4 text-emerald-400" /> Liga Depto. Manifiestos
          </button>

          <button
            type="button"
            onClick={() => void exportarExcel()}
            disabled={exportando}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 text-white font-bold rounded-lg hover:bg-emerald-700 transition disabled:opacity-50"
          >
            {exportando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Exportar Historial Completo
          </button>
        </div>
      </div>

      {/* GRÁFICAS FINANCIERAS CON ECHARTS */}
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

      {/* TABLERO DE CUMPLIMIENTO DIARIO Y KG RETIRADOS */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">Tablero de Cumplimiento Diario</h2>
            <p className="text-xs text-slate-500">Avance de unidades solicitadas vs. cumplidas y kilogramos retirados.</p>
          </div>
          <input
            type="date"
            value={fechaDashboard}
            onChange={(e) => setFechaDashboard(e.target.value)}
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg font-bold"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-bold text-slate-500 uppercase">Unidades Pedidas ({fechaDashboard})</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              {resumenKpis.cumplidasHoy}{" "}
              <span className="text-sm font-semibold text-slate-400">/ {resumenKpis.pedidasHoy}</span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
            <div className="text-[11px] font-bold text-emerald-700 uppercase">% Cumplimiento Día</div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1">{resumenKpis.pctHoy}%</div>
          </div>

          <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
            <div className="text-[11px] font-bold text-blue-700 uppercase">Kg Retirados ({fechaDashboard})</div>
            <div className="text-xl font-extrabold text-blue-800 mt-1">
              {resumenKpis.kgHoy.toLocaleString("es-MX", { maximumFractionDigits: 0 })} Kg
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
            <div className="text-[11px] font-bold text-amber-700 uppercase">Kg Últimos 10 Días</div>
            <div className="text-xl font-extrabold text-amber-800 mt-1">
              {resumenKpis.kgTotal10d.toLocaleString("es-MX", { maximumFractionDigits: 0 })} Kg
            </div>
          </div>
        </div>
      </div>

      {/* GRÁFICAS DE CUMPLIMIENTO Y KG CON ECHARTS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-1">📊 Cumplimiento Diario del Plan (Últimos 10 días)</h3>
          <p className="text-[11px] text-slate-500 mb-3">
            Porcentaje de unidades cumplidas respecto a las programadas por día.
          </p>
          <ReactECharts option={optionCumplimiento} style={{ height: "260px", width: "100%" }} />
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-1">⚖️ Kilogramos Retirados por Día (Últimos 10 días)</h3>
          <p className="text-[11px] text-slate-500 mb-3">Suma diaria de peso neto retirado (Kg).</p>
          <ReactECharts option={optionKgRetirados} style={{ height: "260px", width: "100%" }} />
        </div>
      </div>
    </div>
  );
}