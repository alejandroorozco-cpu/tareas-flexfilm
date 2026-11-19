// src/features/scrap/components/VistaReportes.tsx
import { useState, useEffect, useMemo } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import {
  obtenerDatosReporte,
  type ReporteDiario,
  type ReporteCodigo,
  type RemisionExcel,
  type TicketExcel,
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

const COLORES_TOP = ["bg-blue-600", "bg-emerald-600", "bg-orange-500", "bg-red-600", "bg-purple-600"];

export function VistaReportes() {
  const [cargando, setCargando] = useState(true);
  const [datosDiarios, setDatosDiarios] = useState<ReporteDiario[]>([]);
  const [datosCodigos, setDatosCodigos] = useState<ReporteCodigo[]>([]);
  const [remisiones, setRemisiones] = useState<RemisionExcel[]>([]);
  const [tickets, setTickets] = useState<TicketExcel[]>([]);

  const [planesRecientes, setPlanesRecientes] = useState<PlanDiarioItem[]>([]);
  const [remisionesRecientes, setRemisionesRecientes] = useState<RemisionHistorial[]>([]);
  const [ticketsBascula, setTicketsBascula] = useState<TicketBascula[]>([]);
  const [fechaDashboard, setFechaDashboard] = useState<string>(hoyISO());

  useEffect(() => {
    async function cargar() {
      try {
        const hace15 = new Date();
        hace15.setDate(hace15.getDate() - 15);
        const desde = hace15.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });

        const [data, planes, remsHist, ticketsBasc] = await Promise.all([
          obtenerDatosReporte(),
          listarPlanDiario(desde),
          listarRemisionesHistorial(200),
          listarTodosTicketsBascula(250),
        ]);

        setDatosDiarios(data.diario);
        setDatosCodigos(data.codigos);
        setRemisiones(data.excelData.remisiones);
        setTickets(data.excelData.tickets);
        setPlanesRecientes(planes);
        setRemisionesRecientes(remsHist);
        setTicketsBascula(ticketsBasc);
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

  const maxIngresoDiario = useMemo(
    () => Math.max(1, ...datosDiarios.map((d) => Number(d.ingresos) || 0)),
    [datosDiarios]
  );

  const totalIngresosCodigos = useMemo(
    () => datosCodigos.reduce((acc, c) => acc + (Number(c.ingresos) || 0), 0),
    [datosCodigos]
  );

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

  const maxKgSerie = useMemo(
    () => Math.max(1000, ...serieUltimos10Dias.map((d) => d.kgRetirados)),
    [serieUltimos10Dias]
  );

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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Resumen Financiero (Últimos 30 días)</h2>
          <p className="text-sm text-slate-500">Ingresos calculados con precio histórico congelado por ticket</p>
        </div>
        <button
          onClick={exportarExcel}
          className="flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 text-white font-bold rounded-lg hover:bg-emerald-700 transition"
        >
          <Download className="w-4 h-4" /> Exportar Historial Completo
        </button>
      </div>

      {/* GRÁFICAS FINANCIERAS LIGERAS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="text-sm font-bold text-slate-600 mb-4 uppercase tracking-wider">Ingresos por Día</h3>
          {datosDiarios.length === 0 ? (
            <p className="text-xs text-slate-400 py-12 text-center">Sin ingresos registrados en el periodo.</p>
          ) : (
            <div className="h-56 flex items-end gap-1.5 pt-4 border-b border-slate-200 overflow-x-auto px-1">
              {datosDiarios.map((d) => {
                const pct = Math.round(((Number(d.ingresos) || 0) / maxIngresoDiario) * 100);
                return (
                  <div key={d.dia} className="flex-1 min-w-[28px] flex flex-col items-center gap-1 h-full justify-end">
                    <span className="text-[9px] font-bold text-emerald-700">
                      ${Math.round(Number(d.ingresos) || 0).toLocaleString("es-MX")}
                    </span>
                    <div className="w-full bg-slate-100 rounded-t-md h-40 flex items-end overflow-hidden">
                      <div
                        className="w-full bg-emerald-600 rounded-t-md transition-all"
                        style={{ height: `${Math.max(4, pct)}%` }}
                        title={`${d.dia}: $${Number(d.ingresos).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`}
                      />
                    </div>
                    <span className="text-[9px] text-slate-500 truncate max-w-full">{d.dia}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="text-sm font-bold text-slate-600 mb-4 uppercase tracking-wider">Top 5 Materiales por Ganancia</h3>
          {datosCodigos.length === 0 ? (
            <p className="text-xs text-slate-400 py-12 text-center">Sin datos de materiales en el periodo.</p>
          ) : (
            <div className="space-y-3.5 pt-2">
              {datosCodigos.map((item, idx) => {
                const monto = Number(item.ingresos) || 0;
                const pct = totalIngresosCodigos > 0 ? Math.round((monto / totalIngresosCodigos) * 100) : 0;
                return (
                  <div key={item.codigo} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="font-mono text-slate-800">{item.codigo}</span>
                      <span className="text-slate-700">
                        ${monto.toLocaleString("es-MX", { minimumFractionDigits: 2 })} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${COLORES_TOP[idx % COLORES_TOP.length]}`}
                        style={{ width: `${Math.max(3, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-1">📊 Cumplimiento Diario del Plan (Últimos 10 días)</h3>
          <p className="text-[11px] text-slate-500 mb-4">
            Porcentaje de unidades cumplidas respecto a las programadas por día.
          </p>

          <div className="h-44 flex items-end gap-2 pt-4 border-b border-slate-200 px-1">
            {serieUltimos10Dias.map((d) => {
              const color =
                d.unidadesPedidas === 0 && d.kgRetirados === 0
                  ? "bg-slate-200"
                  : d.pctCumplimiento >= 90
                  ? "bg-emerald-500"
                  : d.pctCumplimiento >= 60
                  ? "bg-amber-500"
                  : "bg-red-500";
              return (
                <div key={d.fecha} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  <span className="text-[10px] font-extrabold text-slate-700">
                    {d.unidadesPedidas > 0 ? `${d.pctCumplimiento}%` : "—"}
                  </span>
                  <div className="w-full bg-slate-100 rounded-t-md h-28 flex items-end overflow-hidden">
                    <div
                      className={`w-full rounded-t-md transition-all ${color}`}
                      style={{ height: `${Math.max(d.unidadesPedidas > 0 ? 8 : 2, d.pctCumplimiento)}%` }}
                      title={`${d.fecha}: ${d.unidadesCumplidas}/${d.unidadesPedidas} unidades (${d.pctCumplimiento}%)`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex gap-2 mt-1.5 px-1">
            {serieUltimos10Dias.map((d) => (
              <div key={d.fecha} className="flex-1 text-center text-[10px] font-semibold text-slate-500">
                {d.etiqueta}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-1">⚖️ Kilogramos Retirados por Día (Últimos 10 días)</h3>
          <p className="text-[11px] text-slate-500 mb-4">Suma diaria de peso neto retirado (Kg).</p>

          <div className="h-44 flex items-end gap-2 pt-4 border-b border-slate-200 px-1">
            {serieUltimos10Dias.map((d) => {
              const alturaPct = Math.round((d.kgRetirados / maxKgSerie) * 100);
              return (
                <div key={d.fecha} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  <span className="text-[9px] font-extrabold text-blue-700">
                    {d.kgRetirados > 0 ? `${(d.kgRetirados / 1000).toFixed(1)}t` : "0"}
                  </span>
                  <div className="w-full bg-slate-100 rounded-t-md h-28 flex items-end overflow-hidden">
                    <div
                      className="w-full bg-blue-600 rounded-t-md transition-all"
                      style={{ height: `${Math.max(d.kgRetirados > 0 ? 8 : 2, alturaPct)}%` }}
                      title={`${d.fecha}: ${d.kgRetirados.toLocaleString("es-MX")} Kg`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex gap-2 mt-1.5 px-1">
            {serieUltimos10Dias.map((d) => (
              <div key={d.fecha} className="flex-1 text-center text-[10px] font-semibold text-slate-500">
                {d.etiqueta}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}