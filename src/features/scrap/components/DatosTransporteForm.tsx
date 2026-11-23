import { useState } from "react";
import { Plus, Link2, ChevronDown, ChevronUp, ShieldCheck } from "lucide-react";
import type { DatosRemision, CampoTransporte, Consignatario, LineaTransporte } from "../types";

interface Props {
  datos: DatosRemision;
  cajas: string[];
  placas: string[];
  conductores: string[];
  consignatarios: Consignatario[];
  lineasTransporte: LineaTransporte[];
  onChangeDatos: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void;
  onSeleccionarConductor: (nombreConductor: string) => void;
  onSeleccionarConsignatario: (nombreConsignatario: string) => void;
  onAbrirModal: (campo: CampoTransporte) => void;
  onGuardarVinculoChofer: () => void;
}

export function DatosTransporteForm({
  datos,
  cajas,
  placas,
  conductores,
  consignatarios,
  lineasTransporte,
  onChangeDatos,
  onSeleccionarConductor,
  onSeleccionarConsignatario,
  onAbrirModal,
  onGuardarVinculoChofer,
}: Props) {
  const [mostrarOpcionales, setMostrarOpcionales] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider">🚛 Datos de Transporte y Destino</h2>
        <button
          type="button"
          onClick={() => setMostrarOpcionales((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1 rounded-lg transition"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          Datos Normativos ISO / SAT / SEMARNAT (Opcional)
          {mostrarOpcionales ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Fila 1: Chofer, Caja, Placas */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Conductor (Autocompleta Destino)</label>
          <div className="flex gap-2">
            <select
              name="conductor"
              value={datos.conductor}
              onChange={(e) => onSeleccionarConductor(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none bg-white font-semibold"
            >
              {conductores.map((cond) => (
                <option key={cond} value={cond}>
                  {cond}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onAbrirModal("conductor")}
              className="p-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors"
              title="Agregar nuevo conductor"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Caja No.</label>
          <div className="flex gap-2">
            <select
              name="caja_no"
              value={datos.caja_no}
              onChange={onChangeDatos}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none bg-white"
            >
              {cajas.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onAbrirModal("caja_no")}
              className="p-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors"
              title="Agregar nueva caja"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Placas Caja</label>
          <div className="flex gap-2">
            <select
              name="placas_caja"
              value={datos.placas_caja}
              onChange={onChangeDatos}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none bg-white"
            >
              {placas.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onAbrirModal("placas_caja")}
              className="p-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors"
              title="Agregar nuevas placas"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Fila 2: Consignatario y Línea de Transporte */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Consignatario</label>
          <div className="flex gap-2">
            <select
              name="consignatario_nombre"
              value={datos.consignatario_nombre}
              onChange={(e) => onSeleccionarConsignatario(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none bg-white"
            >
              {!consignatarios.some((c) => c.nombre === datos.consignatario_nombre) && (
                <option value={datos.consignatario_nombre}>{datos.consignatario_nombre}</option>
              )}
              {consignatarios.map((c) => (
                <option key={c.id} value={c.nombre}>
                  {c.nombre}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onAbrirModal("consignatario")}
              className="p-2 bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
              title="Agregar nuevo consignatario"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] text-slate-500 mt-1 truncate" title={datos.consignatario_direccion}>
            📍 {datos.consignatario_direccion}
          </p>
        </div>

        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-xs font-semibold text-slate-600">Línea de Transporte</label>
            <button
              type="button"
              onClick={onGuardarVinculoChofer}
              className="text-[11px] font-semibold text-brand hover:underline flex items-center gap-1"
              title="Guardar esta combinación como predeterminada para el chofer seleccionado"
            >
              <Link2 className="w-3 h-3" /> Fijar a {datos.conductor}
            </button>
          </div>
          <div className="flex gap-2">
            <select
              name="linea_transporte"
              value={datos.linea_transporte}
              onChange={onChangeDatos}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none bg-white"
            >
              {!lineasTransporte.some((l) => l.nombre === datos.linea_transporte) && (
                <option value={datos.linea_transporte}>{datos.linea_transporte}</option>
              )}
              {lineasTransporte.map((l) => (
                <option key={l.id} value={l.nombre}>
                  {l.nombre}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onAbrirModal("linea_transporte")}
              className="p-2 bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
              title="Agregar nueva línea de transporte"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Panel colapsable opcional (se guarda en BD sin alterar impresión) */}
      {mostrarOpcionales && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 bg-emerald-50/50 p-3.5 rounded-xl border border-emerald-200">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Sello / Marchamo</label>
            <input
              type="text"
              name="sello_no"
              value={datos.sello_no || ""}
              onChange={onChangeDatos}
              placeholder="Opcional"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white uppercase"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Placas Tracto</label>
            <input
              type="text"
              name="placas_tracto"
              value={datos.placas_tracto || ""}
              onChange={onChangeDatos}
              placeholder="Opcional"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white uppercase"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Licencia Chofer</label>
            <input
              type="text"
              name="licencia_chofer"
              value={datos.licencia_chofer || ""}
              onChange={onChangeDatos}
              placeholder="Opcional"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white uppercase"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Folio Carta Porte</label>
            <input
              type="text"
              name="folio_carta_porte"
              value={datos.folio_carta_porte || ""}
              onChange={onChangeDatos}
              placeholder="Opcional"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white uppercase"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">No. Manifiesto</label>
            <input
              type="text"
              name="manifiesto_no"
              value={datos.manifiesto_no || ""}
              onChange={onChangeDatos}
              placeholder="Opcional"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white uppercase"
            />
          </div>
        </div>
      )}
    </div>
  );
}