// src/features/scrap/components/VistaFormulario.tsx
import { Printer, Loader2 } from "lucide-react";
import type { Material, DatosRemision, TicketLinea, CampoTransporte } from "../types";
import { TablaTickets } from "./TablaTickets";
import { SeccionTransporte } from "./SeccionTransporte";

interface Props {
  datos: DatosRemision;
  lineas: TicketLinea[];
  materiales: Material[];
  pesoNetoTotal: number;
  pesoBrutoTotal: number;
  imprimiendo: boolean;
  cajas: string[];
  placas: string[];
  conductores: string[];
  onChangeDatos: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void;
  onLineaChange: (index: number, field: keyof TicketLinea, value: string) => void;
  onAgregarLinea: () => void;
  onEliminarLinea: (index: number) => void;
  onAbrirModal: (campo: CampoTransporte) => void;
  onGuardarEImprimir: () => void;
}

export function VistaFormulario({
  datos,
  lineas,
  materiales,
  pesoNetoTotal,
  pesoBrutoTotal,
  imprimiendo,
  cajas,
  placas,
  conductores,
  onChangeDatos,
  onLineaChange,
  onAgregarLinea,
  onEliminarLinea,
  onAbrirModal,
  onGuardarEImprimir,
}: Props) {
  return (
    <>
      {/* Barra superior de folio y botón guardar */}
      <div className="flex justify-between items-center bg-blue-50 border border-blue-200 p-4 rounded-xl">
        <div>
          <p className="text-sm text-blue-900 font-semibold">Folio a generar:</p>
          <p className="text-2xl font-bold text-brand">{datos.remision_no || "..."}</p>
        </div>
        <button
          onClick={onGuardarEImprimir}
          disabled={imprimiendo}
          className="flex items-center gap-2 px-6 py-3 rounded-xl bg-brand text-white font-bold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50"
        >
          {imprimiendo ? <Loader2 className="w-5 h-5 animate-spin" /> : <Printer className="w-5 h-5" />}
          Guardar e Imprimir
        </button>
      </div>

      {/* Tarjeta principal con los campos */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6 shadow-sm">
        
        <TablaTickets
          materiales={materiales}
          lineas={lineas}
          pesoNetoTotal={pesoNetoTotal}
          pesoBrutoTotal={pesoBrutoTotal}
          onAgregarLinea={onAgregarLinea}
          onEliminarLinea={onEliminarLinea}
          onLineaChange={onLineaChange}
        />

        <hr className="border-slate-100" />

        <SeccionTransporte
          datos={datos}
          cajas={cajas}
          placas={placas}
          conductores={conductores}
          onChange={onChangeDatos as any}
          onAbrirModal={onAbrirModal}
        />

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Observaciones</label>
          <textarea
            name="observaciones"
            rows={2}
            value={datos.observaciones}
            onChange={onChangeDatos}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg resize-none focus:ring-2 focus:ring-brand/20 outline-none"
          />
        </div>
      </div>
    </>
  );
}
