import { useState, useEffect } from "react";
import { X, CalendarDays, FileText } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Props = {
  onClose: () => void;
  empleado: any;
};

export function ModalHistorial({ onClose, empleado }: Props) {
  const [historial, setHistorial] = useState<any[]>([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    const cargarHistorial = async () => {
      setCargando(true);
      const { data, error } = await supabase
        .from("vacaciones_solicitudes")
        .select("*")
        .eq("empleado_id", empleado.user_id)
        .order("fecha_inicio", { ascending: false });

      if (data) setHistorial(data);
      setCargando(false);
    };

    cargarHistorial();
  }, [empleado]);

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl relative my-8 flex flex-col max-h-[85vh]">
        
        <div className="p-4 border-b flex justify-between items-center bg-slate-100 rounded-t-lg">
          <div>
            <h3 className="font-bold text-lg text-slate-800">Historial de Vacaciones</h3>
            <p className="text-sm text-slate-500">{empleado.empleado_nombre}</p>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-red-600"><X className="w-6 h-6" /></button>
        </div>

        <div className="p-4 overflow-y-auto flex-1">
          {cargando ? (
            <p className="text-center text-slate-500 py-10">Cargando historial...</p>
          ) : historial.length === 0 ? (
            <p className="text-center text-slate-500 py-10">No hay solicitudes registradas para este empleado.</p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="p-3">Fechas</th>
                  <th className="p-3">Tipo</th>
                  <th className="p-3 text-center">Días</th>
                  <th className="p-3">Quién cubre</th>
                </tr>
              </thead>
              <tbody>
                {historial.map((h) => (
                  <tr key={h.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="p-3 text-slate-700 font-medium">
                      {h.fecha_inicio} <span className="text-slate-400 mx-1">al</span> {h.fecha_fin}
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                        h.tipo === "VACACIONES" ? "bg-blue-100 text-blue-700" :
                        h.tipo === "PERMISO" ? "bg-orange-100 text-orange-700" :
                        "bg-purple-100 text-purple-700"
                      }`}>
                        {h.tipo}
                      </span>
                    </td>
                    <td className="p-3 text-center font-bold text-slate-700">{h.dias}</td>
                    <td className="p-3 text-slate-500">{h.comentarios || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

      </div>
    </div>
  );
}