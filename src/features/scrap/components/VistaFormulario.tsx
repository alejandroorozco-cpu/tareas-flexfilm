import { useMemo } from "react";
import { Printer, Loader2, Scale, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import type {
  DatosRemision,
  TicketLinea,
  Material,
  CampoTransporte,
  Consignatario,
  LineaTransporte,
} from "../types";
import { DatosTransporteForm } from "./DatosTransporteForm";
import { TablaTickets } from "./TablaTickets";

interface Props {
  datos: DatosRemision;
  lineas: TicketLinea[];
  materiales: Material[];
  pesoNetoTotal: number;
  pesoBrutoTotal: number;
  imprimiendo: boolean;
  pendientesBasculaCount: number;
  cajas: string[];
  placas: string[];
  conductores: string[];
  consignatarios: Consignatario[];
  lineasTransporte: LineaTransporte[];
  onChangeDatos: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void;
  onSeleccionarConductor: (nombreConductor: string) => void;
  onSeleccionarConsignatario: (nombreConsignatario: string) => void;
  onGuardarVinculoChofer: () => void;
  onLineaChange: (index: number, field: keyof TicketLinea, value: string) => void;
  onAgregarLinea: () => void;
  onEliminarLinea: (index: number) => void;
  onAbrirModal: (campo: CampoTransporte) => void;
  onAbrirModalBascula: () => void;
  onGuardarEImprimir: () => void;
}

export function VistaFormulario({
  datos,
  lineas,
  materiales,
  pesoNetoTotal,
  pesoBrutoTotal,
  imprimiendo,
  pendientesBasculaCount,
  cajas,
  placas,
  conductores,
  consignatarios,
  lineasTransporte,
  onChangeDatos,
  onSeleccionarConductor,
  onSeleccionarConsignatario,
  onGuardarVinculoChofer,
  onLineaChange,
  onAgregarLinea,
  onEliminarLinea,
  onAbrirModal,
  onAbrirModalBascula,
  onGuardarEImprimir,
}: Props) {
  const hayMezclaVentaServicio = useMemo(() => {
    const mapaTipoPorCodigo: Record<string, string> = {};
    materiales.forEach((m) => {
      const cod = String(m.codigo || "").trim().toUpperCase();
      if (cod) {
        mapaTipoPorCodigo[cod] = String(m.tipo_operacion || "").trim().toUpperCase();
      }
    });

    const tiposEnRemision = new Set<string>();
    lineas.forEach((l) => {
      const cod = String(l.codigo || "").trim().toUpperCase();
      if (!cod) return;
      const tipo = mapaTipoPorCodigo[cod] || "SIN_COSTO";
      tiposEnRemision.add(tipo);
    });

    return tiposEnRemision.has("VENTA") && tiposEnRemision.has("SERVICIO");
  }, [lineas, materiales]);

  function manejarGuardarConValidacion() {
    if (hayMezclaVentaServicio) {
      toast.error("No se pueden mezclar tickets de VENTA y SERVICIO en una misma remisión.");
      return;
    }

    onGuardarEImprimir();
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
      {/* Cabecera */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
        <div>
          <label className="block text-xs font-bold text-slate-500 uppercase">Fecha</label>
          <input
            type="text"
            name="fecha"
            value={datos.fecha}
            onChange={onChangeDatos}
            className="mt-1 w-full px-3 py-1.5 text-sm border border-slate-300 rounded bg-white"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-500 uppercase">Formato</label>
          <input
            type="text"
            value={datos.formato}
            readOnly
            className="mt-1 w-full px-3 py-1.5 text-sm border border-slate-200 rounded bg-slate-100 text-slate-600"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-500 uppercase">Remisión No.</label>
          <input
            type="text"
            value={datos.remision_no}
            readOnly
            className="mt-1 w-full px-3 py-1.5 text-sm border border-slate-200 rounded bg-slate-100 font-bold text-brand"
          />
        </div>
      </div>

      {/* Datos de Transporte y Destino */}
      <DatosTransporteForm
        datos={datos}
        cajas={cajas}
        placas={placas}
        conductores={conductores}
        consignatarios={consignatarios}
        lineasTransporte={lineasTransporte}
        onChangeDatos={onChangeDatos}
        onSeleccionarConductor={onSeleccionarConductor}
        onSeleccionarConsignatario={onSeleccionarConsignatario}
        onAbrirModal={onAbrirModal}
        onGuardarVinculoChofer={onGuardarVinculoChofer}
      />

      <hr className="border-slate-100" />

      {/* Barra de Importación desde Báscula */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Scale className="w-5 h-5 text-emerald-700 shrink-0" />
          <div className="text-xs">
            <span className="font-bold text-emerald-900">Tickets recibidos desde Báscula: </span>
            <span className="inline-block bg-emerald-600 text-white font-extrabold px-2 py-0.5 rounded-full">
              {pendientesBasculaCount} pendiente(s)
            </span>
            <p className="text-emerald-700 mt-0.5">Importa los tickets pesados con sus fotos y luego asígnales su código de material.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onAbrirModalBascula}
          className="px-4 py-2 bg-emerald-600 text-white font-bold text-xs rounded-lg hover:bg-emerald-700 transition shrink-0 shadow-sm"
        >
          📥 Importar Tickets de Báscula
        </button>
      </div>

      {/* Tickets */}
      <TablaTickets
        materiales={materiales}
        lineas={lineas}
        pesoNetoTotal={pesoNetoTotal}
        pesoBrutoTotal={pesoBrutoTotal}
        onAgregarLinea={onAgregarLinea}
        onEliminarLinea={onEliminarLinea}
        onLineaChange={onLineaChange}
      />

      {hayMezclaVentaServicio && (
        <div className="bg-red-50 border border-red-300 text-red-800 rounded-xl p-3.5 flex items-center gap-2.5 text-xs font-bold">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
          <span>No se puede hacer esto: en una misma remisión no se pueden mezclar tickets de VENTA y SERVICIO.</span>
        </div>
      )}

      {/* Observaciones */}
      <div>
        <label className="block text-xs font-semibold text-slate-600 mb-1">Observaciones</label>
        <textarea
          name="observaciones"
          rows={2}
          value={datos.observaciones}
          onChange={onChangeDatos}
          placeholder="Escribe alguna nota adicional..."
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/20 outline-none"
        />
      </div>

      {/* Botón Acción */}
      <div className="flex justify-end pt-4 border-t border-slate-100">
        <button
          type="button"
          onClick={manejarGuardarConValidacion}
          disabled={imprimiendo || hayMezclaVentaServicio}
          className="flex items-center gap-2 px-6 py-3 bg-brand text-white font-bold rounded-xl hover:bg-brand-dark transition-all shadow-md disabled:opacity-50"
        >
          {imprimiendo ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" /> Procesando...
            </>
          ) : (
            <>
              <Printer className="w-5 h-5" /> Guardar e Imprimir Remisión
            </>
          )}
        </button>
      </div>
    </div>
  );
}