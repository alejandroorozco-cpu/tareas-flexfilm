import { useState, useEffect } from "react";
import { X } from "lucide-react";
import { FormatoVacaciones } from "./FormatoVacaciones";

type Props = {
  empleadoNombre: string;
  fechaIngreso: string;
  onClose: () => void;
};

export function FormularioVacaciones({ empleadoNombre, fechaIngreso, onClose }: Props) {
  const [tipoSolicitud, setTipoSolicitud] = useState<"tiempo" | "vacaciones" | "permiso">("vacaciones");
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");
  const [dias, setDias] = useState<number | "">("");
  const [comentarios, setComentarios] = useState("");

  useEffect(() => {
    if (fechaInicio && fechaFin) {
      const inicio = new Date(fechaInicio + "T12:00:00");
      const fin = new Date(fechaFin + "T12:00:00");
      const diffTime = Math.abs(fin.getTime() - inicio.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
      setDias(diffDays);
    } else {
      setDias("");
    }
  }, [fechaInicio, fechaFin]);

  const getFechaPartes = (fecha: string) => {
    if (!fecha) return { d: "", m: "", a: "" };
    const [anio, mes, dia] = fecha.split("-");
    return { d: dia, m: mes, a: anio };
  };

  const ingresoPartes = getFechaPartes(fechaIngreso);

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 overflow-y-auto no-print-container">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-6xl relative my-8 flex flex-col h-[90vh]">
        
        {/* Controles del Formulario */}
        <div className="p-4 border-b flex flex-wrap gap-4 justify-between items-center bg-slate-100 rounded-t-lg shrink-0 no-print">
          <div className="flex gap-2 flex-wrap items-end">
            <div>
              <label className="block text-xs font-medium mb-1">Tipo</label>
              <select value={tipoSolicitud} onChange={(e) => setTipoSolicitud(e.target.value as any)} className="border p-1.5 rounded text-sm">
                <option value="vacaciones">Vacaciones</option>
                <option value="tiempo">Tiempo por Tiempo</option>
                <option value="permiso">Permiso</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Del</label>
              <input type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} className="border p-1 rounded text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Al</label>
              <input type="date" value={fechaFin} onChange={(e) => setFechaFin(e.target.value)} className="border p-1 rounded text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Comentarios</label>
              <input type="text" value={comentarios} onChange={(e) => setComentarios(e.target.value)} placeholder="Opcional" className="border p-1 rounded text-sm w-48" />
            </div>
            <div className="bg-blue-50 border border-blue-200 px-3 py-1.5 rounded text-sm font-bold text-blue-700 flex items-center gap-1 h-[34px]">
              {dias !== "" ? dias : 0} Días
            </div>
          </div>
          <div className="flex gap-2 items-center">
            <button onClick={() => window.print()} className="bg-blue-600 text-white px-4 py-2 rounded flex items-center gap-2 hover:bg-blue-700 text-sm font-medium">
              Imprimir / PDF
            </button>
            <button onClick={onClose} className="text-slate-500 hover:text-red-600 p-2"><X className="w-6 h-6" /></button>
          </div>
        </div>

        {/* Aquí se renderiza el componente del formato */}
        <div className="flex-1 overflow-auto bg-gray-200 p-4 flex justify-center no-print-area">
          <FormatoVacaciones
            empleadoNombre={empleadoNombre}
            fechaIngreso={fechaIngreso}
            onClose={onClose}
          />
        </div>

      </div>
    </div>
  );
}