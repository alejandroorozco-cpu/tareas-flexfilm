import { useState, useEffect, useRef } from "react";
import { Download, X } from "lucide-react";

type Props = {
  empleadoNombre: string;
  fechaIngreso: string;
  onClose: () => void;
};

export function FormatoOficial({ empleadoNombre, fechaIngreso, onClose }: Props) {
  const [tipo, setTipo] = useState("VACACIONES");
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");
  const [dias, setDias] = useState<number | "">("");
  const iframeRef = useRef<HTMLIFrameElement>(null);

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

  const imprimir = () => {
    if (iframeRef.current && iframeRef.current.contentWindow) {
      iframeRef.current.contentWindow.focus();
      iframeRef.current.contentWindow.print();
    }
  };

  const ing = getFechaPartes(fechaIngreso);
  const ini = getFechaPartes(fechaInicio);
  const fin = getFechaPartes(fechaFin);

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-5xl relative my-8 flex flex-col h-[90vh]">
        
        <div className="p-4 border-b flex flex-wrap gap-4 justify-between items-center bg-slate-100 rounded-t-lg shrink-0">
          <div className="flex gap-2 flex-wrap items-end">
            <div>
              <label className="block text-xs font-medium mb-1">Tipo</label>
              <select value={tipo} onChange={(e) => setTipo(e.target.value)} className="border p-1.5 rounded text-sm">
                <option value="VACACIONES">Vacaciones</option>
                <option value="TIEMPO POR TIEMPO">Tiempo por Tiempo</option>
                <option value="PERMISO">Permiso</option>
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
            <div className="bg-blue-50 border border-blue-200 px-3 py-1.5 rounded text-sm font-bold text-blue-700 flex items-center gap-1 h-[34px]">
              {dias !== "" ? dias : 0} Días
            </div>
          </div>
          <div className="flex gap-2 items-center">
            <button onClick={imprimir} className="bg-blue-600 text-white px-4 py-2 rounded flex items-center gap-2 hover:bg-blue-700 text-sm font-medium">
              <Download className="w-4 h-4" /> Imprimir / PDF
            </button>
            <button onClick={onClose} className="text-slate-500 hover:text-red-600 p-2"><X className="w-6 h-6" /></button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-gray-200 p-4 flex justify-center">
          <iframe
            ref={iframeRef}
            src="/src/features/vacaciones/formatoOriginal.html"
            style={{ width: "100%", minWidth: "8.5in", height: "100%", border: "none", backgroundColor: "white" }}
            title="Vista previa del formato"
            sandbox="allow-same-origin allow-scripts"
            onLoad={() => {
              // Aquí inyectaremos los datos en el HTML
              const doc = iframeRef.current?.contentWindow?.document;
              if (!doc) return;
              
              // Llenar Nombre
              const empName = doc.querySelector('input[name="emp_name"]') as HTMLInputElement;
              if (empName) empName.value = empleadoNombre;

              // Llenar Fecha Ingreso
              const ingDia = doc.querySelector('input[name="ing_dia"]') as HTMLInputElement;
              const ingMes = doc.querySelector('input[name="ing_mes"]') as HTMLInputElement;
              const ingAnio = doc.querySelector('input[name="ing_anio"]') as HTMLInputElement;
              if (ingDia) ingDia.value = ing.d;
              if (ingMes) ingMes.value = ing.m;
              if (ingAnio) ingAnio.value = ing.a;

              // Llenar Días y Periodo
              const diasInput = doc.querySelector('input[name="dias"]') as HTMLInputElement;
              const fDia = doc.querySelector('input[name="f_dia"]') as HTMLInputElement;
              const fMes = doc.querySelector('input[name="f_mes"]') as HTMLInputElement;
              const fAnio = doc.querySelector('input[name="f_anio"]') as HTMLInputElement;
              const tDia = doc.querySelector('input[name="t_dia"]') as HTMLInputElement;
              const tMes = doc.querySelector('input[name="t_mes"]') as HTMLInputElement;
              const tAnio = doc.querySelector('input[name="t_anio"]') as HTMLInputElement;
              
              if (diasInput) diasInput.value = dias !== "" ? String(dias) : "";
              if (fDia) fDia.value = ini.d;
              if (fMes) fMes.value = ini.m;
              if (fAnio) fAnio.value = ini.a;
              if (tDia) tDia.value = fin.d;
              if (tMes) tMes.value = fin.m;
              if (tAnio) tAnio.value = fin.a;

              // Marcar el radio button
              const radios = doc.querySelectorAll('input[name="tipo"]');
              radios.forEach((r: any) => {
                if (r.value === tipo) r.checked = true;
              });
            }}
          />
        </div>
      </div>
    </div>
  );
}