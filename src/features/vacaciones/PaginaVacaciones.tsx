import { useState, useEffect } from "react";
import { CalendarDays, Save, Trash2, Users, Gift, MinusCircle, FileText, Edit, X, AlertTriangle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/authStore";
import { ModalSolicitud } from "./ModalSolicitud";
import { ModalHistorial } from "./ModalHistorial";

import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";

function diasPorAnio(anios: number): number {
  if (anios === 1) return 12; if (anios === 2) return 14; if (anios === 3) return 16;
  if (anios === 4) return 18; if (anios === 5) return 20;
  if (anios >= 6 && anios <= 10) return 22; if (anios >= 11 && anios <= 15) return 24;
  if (anios >= 16 && anios <= 20) return 26; if (anios >= 21 && anios <= 25) return 28;
  if (anios >= 26 && anios <= 30) return 30;
  return 30 + Math.floor((anios - 30) / 5) * 2;
}

export function PaginaVacaciones() {
  const { usuario } = useAuthStore();
  const esAdmin = usuario?.rol === "admin";

  const [vista, setVista] = useState<"saldos" | "calendario">("saldos");
  const [registros, setRegistros] = useState<any[]>([]);
  const [solicitudes, setSolicitudes] = useState<any[]>([]);
  const [cargando, setCargando] = useState(false);
  
  const [modalSolicitud, setModalSolicitud] = useState<any>(null);
  const [modalHistorial, setModalHistorial] = useState<any>(null);
  const [modalEditar, setModalEditar] = useState<any>(null);
  
  const [editNumero, setEditNumero] = useState("");
  const [editDepto, setEditDepto] = useState("");
  const [editFechaIngreso, setEditFechaIngreso] = useState("");

  const [nombre, setNombre] = useState("");
  const [fechaIngreso, setFechaIngreso] = useState("");
  const [diasActuales, setDiasActuales] = useState<number | "">("");
  const [numeroEmpleado, setNumeroEmpleado] = useState("");
  const [departamento, setDepartamento] = useState("");

  const cargarDatos = async () => {
    if (!usuario) return;
    setCargando(true);
    
    // 1. Cargar Saldos (Filtrado para empleados, todo para admin)
    let queryReg = supabase.from("vacaciones_registros").select("*").order("creado_en", { ascending: true });
    if (!esAdmin) queryReg = queryReg.eq("user_id", usuario.uid);
    const { data: regs } = await queryReg;
    if (regs) setRegistros(regs);

    // 2. Cargar Solicitudes (SIEMPRE TODAS, para que todos vean el calendario y traslapes)
    const { data: sols } = await supabase
      .from("vacaciones_solicitudes")
      .select("*")
      .order("fecha_inicio", { ascending: true });
    if (sols) setSolicitudes(sols);

    setCargando(false);
  };

  useEffect(() => { cargarDatos(); }, [usuario, esAdmin]);

  const handleGuardar = async () => {
    if (!usuario || !nombre || !fechaIngreso || diasActuales === "") return;
    
    const { error } = await supabase.from("vacaciones_registros").insert({
      empleado_nombre: nombre,
      fecha_ingreso: fechaIngreso,
      dias_actuales: Number(diasActuales),
      numero_empleado: numeroEmpleado,
      departamento: departamento,
      user_id: usuario.uid,
      creado_por: usuario.email,
      proximo_aniversario: "2026-01-01"
    });

    if (!error) {
      setNombre(""); setFechaIngreso(""); setDiasActuales(""); setNumeroEmpleado(""); setDepartamento("");
      cargarDatos();
    } else {
      alert("Error al guardar: " + error.message);
    }
  };

  const handleAbrirEditar = (registro: any) => {
    setEditNumero(registro.numero_empleado || "");
    setEditDepto(registro.departamento || "");
    setEditFechaIngreso(registro.fecha_ingreso || "");
    setModalEditar(registro);
  };

  const handleGuardarEdicion = async () => {
    if (!modalEditar) return;
    const { error } = await supabase.from("vacaciones_registros").update({
      numero_empleado: editNumero,
      departamento: editDepto,
      fecha_ingreso: editFechaIngreso
    }).eq("id", modalEditar.id);

    if (!error) {
      setModalEditar(null);
      cargarDatos();
    } else {
      alert("Error al guardar: " + error.message);
    }
  };

  const eventosCalendario = solicitudes.map((s) => {
    const fechaFin = new Date(s.fecha_fin + "T12:00:00");
    fechaFin.setDate(fechaFin.getDate() + 1);
    return {
      id: s.id.toString(),
      title: `${s.empleado_nombre} (${s.dias}d)`,
      start: s.fecha_inicio,
      end: fechaFin.toISOString().split("T")[0],
      backgroundColor: s.tipo === "VACACIONES" ? "#2563eb" : s.tipo === "PERMISO" ? "#ea580c" : "#9333ea",
      borderColor: "transparent",
      extendedProps: { ...s }
    };
  });

  const verificarTraslapes = () => {
    const traslapes: string[] = [];
    for (let i = 0; i < solicitudes.length; i++) {
      for (let j = i + 1; j < solicitudes.length; j++) {
        const a = solicitudes[i];
        const b = solicitudes[j];
        if (a.departamento === b.departamento && a.departamento) {
          const aInicio = new Date(a.fecha_inicio).getTime();
          const aFin = new Date(a.fecha_fin).getTime();
          const bInicio = new Date(b.fecha_inicio).getTime();
          const bFin = new Date(b.fecha_fin).getTime();
          if (aInicio <= bFin && aFin >= bInicio) {
            traslapes.push(`Â¡Alerta! ${a.empleado_nombre} y ${b.empleado_nombre} se traslapan en el depto ${a.departamento}.`);
          }
        }
      }
    }
    return traslapes;
  };

  const alertas = verificarTraslapes();

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <div className="flex items-center gap-3">
          <CalendarDays className="w-8 h-8 text-blue-600" />
          <h1 className="text-3xl font-bold">Control de Vacaciones</h1>
        </div>
        
        <div className="flex bg-slate-200 rounded-lg p-1">
          <button onClick={() => setVista("saldos")} className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${vista === "saldos" ? "bg-white shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>
            Saldos del Equipo
          </button>
          <button onClick={() => setVista("calendario")} className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${vista === "calendario" ? "bg-white shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>
            Calendario y Traslapes
          </button>
        </div>
      </div>

      {modalSolicitud && (
        <ModalSolicitud 
          onClose={() => { setModalSolicitud(null); cargarDatos(); }} 
          datosEmpleado={modalSolicitud} 
          nombreAutorizado={
            modalSolicitud.user_id === usuario?.uid 
              ? (usuario?.nombre || usuario?.email?.split("@")[0] || modalSolicitud.empleado_nombre)
              : modalSolicitud.empleado_nombre
          } 
        />
      )}
      {modalHistorial && <ModalHistorial onClose={() => setModalHistorial(null)} empleado={modalHistorial} />}

      {modalEditar && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-lg">Editar mis datos</h3>
              <button onClick={() => setModalEditar(null)} className="text-slate-500 hover:text-red-600"><X className="w-6 h-6" /></button>
            </div>
            <div className="flex flex-col gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">No. Empleado</label>
                <input type="text" value={editNumero} onChange={(e) => setEditNumero(e.target.value)} className="w-full p-2 border rounded text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Departamento</label>
                <input type="text" value={editDepto} onChange={(e) => setEditDepto(e.target.value)} className="w-full p-2 border rounded text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Fecha de Ingreso</label>
                <input type="date" value={editFechaIngreso} onChange={(e) => setEditFechaIngreso(e.target.value)} className="w-full p-2 border rounded text-sm" />
              </div>
              <button onClick={handleGuardarEdicion} className="mt-4 bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 flex items-center justify-center gap-2">
                <Save className="w-4 h-4" /> Guardar mis datos
              </button>
            </div>
          </div>
        </div>
      )}

      {vista === "saldos" && (
        <>
          <div id="form-nuevo-empleado" className="bg-white p-6 rounded-lg shadow-sm border border-slate-200 mb-8">
            <h2 className="text-lg font-semibold mb-4">Registrar mi Saldo Inicial</h2>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium mb-1">Nombre</label>
                <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} className="w-full p-2 border rounded-md" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">No. Empleado</label>
                <input type="text" value={numeroEmpleado} onChange={(e) => setNumeroEmpleado(e.target.value)} className="w-full p-2 border rounded-md" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Departamento</label>
                <input type="text" value={departamento} onChange={(e) => setDepartamento(e.target.value)} className="w-full p-2 border rounded-md" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Fecha Ingreso</label>
                <input type="date" value={fechaIngreso} onChange={(e) => setFechaIngreso(e.target.value)} className="w-full p-2 border rounded-md" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">DÃ­as Actuales</label>
                <input type="number" value={diasActuales} onChange={(e) => setDiasActuales(e.target.value === "" ? "" : Number(e.target.value))} className="w-full p-2 border rounded-md" />
              </div>
            </div>
            <button onClick={handleGuardar} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700">
              <Save className="w-4 h-4" /> Guardar Registro
            </button>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
            <div className="p-4 border-b flex justify-between items-center bg-slate-50">
              <h2 className="text-xl font-semibold flex items-center gap-2">
                <Users className="w-5 h-5"/> Saldos del Equipo
              </h2>
              {esAdmin && (
                <button onClick={() => document.getElementById('form-nuevo-empleado')?.scrollIntoView({ behavior: 'smooth' })} className="text-sm bg-green-600 text-white px-3 py-1.5 rounded-md hover:bg-green-700">
                  + Nuevo Empleado
                </button>
              )}
            </div>

            {!esAdmin && registros.length === 0 && (
              <div className="bg-blue-50 border-l-4 border-blue-500 p-4 text-sm text-blue-700 m-4 rounded">
                <strong>Â¡AÃºn no tienes registro!</strong> Por favor, llena el formulario de arriba con tus datos para poder generar solicitudes de vacaciones.
              </div>
            )}

            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 border-b border-slate-200">
                <tr>
                  <th className="p-4">Empleado</th>
                  <th className="p-4 text-center">DÃ­as Disponibles</th>
                  <th className="p-4 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {registros.map((r) => (
                  <tr key={r.id} className="border-t border-slate-200 hover:bg-slate-50">
                    <td className="p-4 font-medium">
                      {/* Lógica: Si es mi registro, uso mi nombre de Auth. Si no, uso el nombre de la tabla */}
                      {r.user_id === usuario?.uid 
                        ? (usuario?.nombre || usuario?.email?.split("@")[0] || r.empleado_nombre)
                        : r.empleado_nombre}
                      <div className="text-xs text-slate-500">No. {r.numero_empleado || '-'} | Depto: {r.departamento || '-'}</div>
                    </td>
                    <td className="p-4 text-center">
                      <span className="bg-green-100 text-green-800 font-bold px-3 py-1 rounded-full">{r.dias_actuales}</span>
                    </td>
                    <td className="p-4 flex flex-wrap justify-center gap-2">
                      {(esAdmin || r.user_id === usuario?.uid) && (
                        <button onClick={() => handleAbrirEditar(r)} className="flex items-center gap-1 text-xs bg-slate-600 text-white px-2 py-1.5 rounded hover:bg-slate-700" title="Editar mis datos personales">
                          <Edit className="w-3 h-3" /> Datos
                        </button>
                      )}
                      <button onClick={() => setModalSolicitud(r)} className="flex items-center gap-1 text-xs bg-blue-600 text-white px-3 py-1.5 rounded hover:bg-blue-700">
                        <FileText className="w-3 h-3" /> Formato
                      </button>
                      <button onClick={() => setModalHistorial(r)} className="flex items-center gap-1 text-xs bg-slate-200 text-slate-700 px-3 py-1.5 rounded hover:bg-slate-300">
                        Historial
                      </button>
                      {esAdmin && (
                        <>
                          <button className="text-xs bg-purple-600 text-white px-2 py-1.5 rounded" title="Sumar AÃ±o"><Gift className="w-3 h-3" /></button>
                          <button className="text-xs bg-orange-500 text-white px-2 py-1.5 rounded" title="Descontar DÃ­as"><MinusCircle className="w-3 h-3" /></button>
                          <button className="text-xs bg-red-600 text-white px-2 py-1.5 rounded" title="Eliminar Registro"><Trash2 className="w-3 h-3" /></button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {vista === "calendario" && (
        <div className="flex flex-col gap-6">
          {alertas.length > 0 && (
            <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-r-lg">
              <div className="flex items-center gap-2 mb-2 text-red-800">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="font-bold">Alerta de Traslapes</h3>
              </div>
              <ul className="list-disc pl-5 text-sm text-red-700 space-y-1">
                {alertas.map((alerta, idx) => <li key={idx}>{alerta}</li>)}
              </ul>
            </div>
          )}
          <div className="bg-white p-6 rounded-lg shadow-sm border border-slate-200">
            <FullCalendar
              plugins={[dayGridPlugin, interactionPlugin]}
              initialView="dayGridMonth"
              locale="es"
              events={eventosCalendario}
              headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,dayGridWeek' }}
              buttonText={{ today: 'Hoy', month: 'Mes', week: 'Semana' }}
              height="auto"
              eventClick={(info) => {
                const data = info.event.extendedProps;
                alert(`Empleado: ${data.empleado_nombre}\nTipo: ${data.tipo}\nDÃ­as: ${data.dias}\nDel: ${data.fecha_inicio} al ${data.fecha_fin}`);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

