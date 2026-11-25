import { toast } from "sonner";
import { useState, useEffect } from "react";
import { X, Printer, Ban } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/authStore";
import { imprimirFormatoSolicitud } from "./ModalSolicitud";

type Props = {
  onClose: () => void;
  empleado: any;
  onActualizado?: () => void;
};

export function ModalHistorial({ onClose, empleado, onActualizado }: Props) {
  const { usuario } = useAuthStore();
  const [historial, setHistorial] = useState<any[]>([]);
  const [cargando, setCargando] = useState(true);
  const [solicitudCancelar, setSolicitudCancelar] = useState<any>(null);
  const [motivoCancelacion, setMotivoCancelacion] = useState("");

  const cargarHistorial = async () => {
    setCargando(true);
    let query = supabase
      .from("vacaciones_solicitudes")
      .select("*")
      .order("fecha_inicio", { ascending: false });

    if (empleado.user_id) {
      query = query.eq("empleado_id", empleado.user_id);
    } else if (empleado.numero_empleado) {
      query = query.eq("numero_empleado", empleado.numero_empleado);
    }

    const { data } = await query;
    if (data) setHistorial(data);
    setCargando(false);
  };

  useEffect(() => {
    cargarHistorial();
  }, [empleado]);

  const handleReimprimir = (h: any) => {
    imprimirFormatoSolicitud({
      numeroEmpleado: empleado.numero_empleado || h.numero_empleado,
      nombreEmpleado: empleado.empleado_nombre || h.empleado_nombre,
      departamento: empleado.departamento || h.departamento,
      fechaIngreso: empleado.fecha_ingreso,
      tipo: h.tipo,
      dias: h.dias,
      fechaInicio: h.fecha_inicio,
      fechaFin: h.fecha_fin,
      cubreA: h.comentarios,
    });
  };

  const abrirModalCancelar = (h: any) => {
    if (h.estatus === "CANCELADA") return;
    setMotivoCancelacion("");
    setSolicitudCancelar(h);
  };

  const confirmarCancelacion = async () => {
    if (!solicitudCancelar) return;
    if (!motivoCancelacion.trim()) {
      toast.warning("Debes escribir un motivo para poder cancelar la solicitud.");
      return;
    }

    const { error } = await supabase
      .from("vacaciones_solicitudes")
      .update({
        estatus: "CANCELADA",
        motivo_cancelacion: motivoCancelacion.trim(),
        cancelado_por: usuario?.nombre || usuario?.email || "Sistema",
        cancelado_en: new Date().toISOString(),
      })
      .eq("id", solicitudCancelar.id);

    if (error) {
      toast.error("Error al cancelar la solicitud: " + error.message);
      return;
    }

    if (solicitudCancelar.tipo === "VACACIONES" && empleado.id) {
      const { data: regActual } = await supabase
        .from("vacaciones_registros")
        .select("dias_actuales")
        .eq("id", empleado.id)
        .single();

      if (regActual) {
        await supabase
          .from("vacaciones_registros")
          .update({ dias_actuales: Number(regActual.dias_actuales) + Number(solicitudCancelar.dias) })
          .eq("id", empleado.id);
      }
    }

    toast.success("Solicitud cancelada y saldo reintegrado.");
    setSolicitudCancelar(null);
    setMotivoCancelacion("");
    await cargarHistorial();
    if (onActualizado) onActualizado();
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-5xl relative my-8 flex flex-col max-h-[85vh]">
        <div className="p-4 border-b flex justify-between items-center bg-slate-100 rounded-t-lg">
          <div>
            <h3 className="font-bold text-lg text-slate-800">Historial Auditable de Solicitudes</h3>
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
                  <th className="p-3">Estatus / Auditoría</th>
                  <th className="p-3 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {historial.map((h) => {
                  const cancelada = h.estatus === "CANCELADA";
                  return (
                    <tr key={h.id} className={`border-b border-slate-100 ${cancelada ? "bg-red-50/50" : "hover:bg-slate-50"}`}>
                      <td className={`p-3 font-medium ${cancelada ? "line-through text-slate-400" : "text-slate-700"}`}>
                        {h.fecha_inicio} <span className="text-slate-400 mx-1">al</span> {h.fecha_fin}
                        {h.comentarios && <div className="text-xs text-slate-500 font-normal no-underline">Cubre: {h.comentarios}</div>}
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
                      <td className={`p-3 text-center font-bold ${cancelada ? "line-through text-slate-400" : "text-slate-700"}`}>{h.dias}</td>
                      <td className="p-3">
                        {cancelada ? (
                          <div>
                            <span className="inline-block bg-red-100 text-red-700 text-xs font-bold px-2 py-0.5 rounded-full">
                              CANCELADA
                            </span>
                            <div className="text-xs text-red-700 mt-1">
                              <strong>Motivo:</strong> {h.motivo_cancelacion || "Sin motivo"}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Por: {h.cancelado_por || "-"} {h.cancelado_en ? `(${new Date(h.cancelado_en).toLocaleDateString()})` : ""}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-block bg-green-100 text-green-700 text-xs font-bold px-2 py-0.5 rounded-full">
                            ACTIVA
                          </span>
                        )}
                      </td>
                      <td className="p-3 flex justify-center gap-2">
                        {!cancelada ? (
                          <>
                            <button
                              onClick={() => handleReimprimir(h)}
                              className="flex items-center gap-1 text-xs bg-blue-600 text-white px-2.5 py-1.5 rounded hover:bg-blue-700"
                              title="Reimprimir formato PDF"
                            >
                              <Printer className="w-3.5 h-3.5" /> Reimprimir
                            </button>
                            <button
                              onClick={() => abrirModalCancelar(h)}
                              className="flex items-center gap-1 text-xs bg-red-600 text-white px-2.5 py-1.5 rounded hover:bg-red-700"
                              title="Cancelar con motivo y quitar del calendario"
                            >
                              <Ban className="w-3.5 h-3.5" /> Cancelar
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400 italic">Registro auditado</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        {solicitudCancelar && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6">
              <div className="flex justify-between items-center mb-3">
                <h4 className="font-bold text-lg text-slate-800">Cancelar Solicitud</h4>
                <button onClick={() => setSolicitudCancelar(null)} className="text-slate-500 hover:text-red-600"><X className="w-5 h-5" /></button>
              </div>
              <p className="text-sm text-slate-600 mb-3">
                Periodo: <strong>{solicitudCancelar.fecha_inicio}</strong> al <strong>{solicitudCancelar.fecha_fin}</strong> ({solicitudCancelar.dias} día(s)).
              </p>
              <label className="block text-sm font-medium mb-1">Motivo obligatorio de cancelación</label>
              <textarea
                rows={3}
                value={motivoCancelacion}
                onChange={(e) => setMotivoCancelacion(e.target.value)}
                placeholder="Ej. Cambio de fecha autorizado por supervisor..."
                className="w-full p-2 border rounded-md text-sm mb-4"
                autoFocus
              />
              <div className="flex justify-end gap-2">
                <button onClick={() => setSolicitudCancelar(null)} className="px-4 py-2 text-sm rounded-md bg-slate-200 hover:bg-slate-300 text-slate-700">
                  Volver
                </button>
                <button onClick={confirmarCancelacion} className="px-4 py-2 text-sm rounded-md bg-red-600 hover:bg-red-700 text-white font-semibold">
                  Confirmar Cancelación
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}