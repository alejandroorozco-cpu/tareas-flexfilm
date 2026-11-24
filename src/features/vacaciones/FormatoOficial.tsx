import { useState, useEffect, useRef, useCallback } from "react";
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
  const [iframeCargado, setIframeCargado] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (fechaInicio && fechaFin) {
      const [y1, m1, d1] = fechaInicio.split("-").map(Number);
      const [y2, m2, d2] = fechaFin.split("-").map(Number);
      const inicio = new Date(y1, m1 - 1, d1);
      const fin = new Date(y2, m2 - 1, d2);

      if (fin < inicio) {
        setDias(0);
        return;
      }

      const diffTime = fin.getTime() - inicio.getTime();
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24)) + 1;
      setDias(diffDays);
    } else {
      setDias("");
    }
  }, [fechaInicio, fechaFin]);

  const getFechaPartes = (fecha: string) => {
    if (!fecha) return { d: "", m: "", a: "" };
    const [anio, mes, dia] = fecha.split("-");
    return { d: dia || "", m: mes || "", a: anio || "" };
  };

  const sincronizarIframe = useCallback(() => {
    const doc = iframeRef.current?.contentWindow?.document;
    if (!doc) return;

    const ing = getFechaPartes(fechaIngreso);
    const ini = getFechaPartes(fechaInicio);
    const fin = getFechaPartes(fechaFin);

    const setVal = (name: string, val: string) => {
      const el = doc.querySelector(`input[name="${name}"]`) as HTMLInputElement | null;
      if (el && el.value !== val) el.value = val;
    };

    setVal("emp_name", empleadoNombre || "");
    setVal("ing_dia", ing.d);
    setVal("ing_mes", ing.m);
    setVal("ing_anio", ing.a);

    setVal("dias", dias !== "" ? String(dias) : "");
    setVal("f_dia", ini.d);
    setVal("f_mes", ini.m);
    setVal("f_anio", ini.a);
    setVal("t_dia", fin.d);
    setVal("t_mes", fin.m);
    setVal("t_anio", fin.a);

    const radios = doc.querySelectorAll('input[name="tipo"]');
    radios.forEach((r) => {
      const radio = r as HTMLInputElement;
      radio.checked = radio.value === tipo;
    });
  }, [empleadoNombre, fechaIngreso, fechaInicio, fechaFin, dias, tipo]);

  useEffect(() => {
    if (iframeCargado) {
      sincronizarIframe();
    }
  }, [iframeCargado, sincronizarIframe]);

  const imprimir = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    sincronizarIframe();
    win.focus();
    win.print();
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-5xl relative my-8 flex flex-col h-[90vh]">
        <div className="p-4 border-b flex flex-wrap gap-4 justify-between items-center bg-slate-100 rounded-t-lg shrink-0">
          <div className="flex gap-2 flex-wrap items-end">
            <div>
              <label className="block text-xs font-medium mb-1">Tipo</label>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                className="border p-1.5 rounded text-sm"
              >
                <option value="VACACIONES">Vacaciones</option>
                <option value="TIEMPO POR TIEMPO">Tiempo por Tiempo</option>
                <option value="PERMISO">Permiso</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Del</label>
              <input
                type="date"
                value={fechaInicio}
                onChange={(e) => setFechaInicio(e.target.value)}
                className="border p-1 rounded text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Al</label>
              <input
                type="date"
                value={fechaFin}
                min={fechaInicio || undefined}
                onChange={(e) => setFechaFin(e.target.value)}
                className="border p-1 rounded text-sm"
              />
            </div>
            <div className="bg-blue-50 border border-blue-200 px-3 py-1.5 rounded text-sm font-bold text-blue-700 flex items-center gap-1 h-[34px]">
              {dias !== "" ? dias : 0} Días
            </div>
          </div>
          <div className="flex gap-2 items-center">
            <button
              onClick={imprimir}
              className="bg-blue-600 text-white px-4 py-2 rounded flex items-center gap-2 hover:bg-blue-700 text-sm font-medium"
            >
              <Download className="w-4 h-4" /> Imprimir / PDF
            </button>
            <button onClick={onClose} className="text-slate-500 hover:text-red-600 p-2">
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-gray-200 p-4 flex justify-center">
          <iframe
            ref={iframeRef}
            src="/src/features/vacaciones/formatoOriginal.html"
            style={{ width: "100%", minWidth: "8.5in", height: "100%", border: "none", backgroundColor: "white" }}
            title="Vista previa del formato"
            sandbox="allow-same-origin allow-scripts allow-modals"
            onLoad={() => {
              setIframeCargado(true);
              sincronizarIframe();
            }}
          />
        </div>
      </div>
    </div>
  );
}