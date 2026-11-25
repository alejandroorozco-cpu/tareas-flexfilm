import { toast } from "sonner";
import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import { CalendarDays, Save, Trash2, Users, Gift, MinusCircle, FileText, Edit, X, AlertTriangle, Printer, History, Ban, ShieldCheck, FileSpreadsheet } from "lucide-react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { supabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/authStore";
import type { Usuario } from "@/types";
import { ModalSolicitud, imprimirFormatoSolicitud } from "./ModalSolicitud";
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

  const queryClient = useQueryClient();
  const [vista, setVista] = useState<"saldos" | "calendario" | "auditoria">("saldos");
  const [uidSeleccionado, setUidSeleccionado] = useState("");
  
  const [modalSolicitud, setModalSolicitud] = useState<any>(null);
  const [modalHistorial, setModalHistorial] = useState<any>(null);
  const [modalEditar, setModalEditar] = useState<any>(null);
  const [mostrarFormNuevo, setMostrarFormNuevo] = useState(false);
  const [modalAccion, setModalAccion] = useState<{ tipo: "cancelar" | "descontar" | "sumar" | "eliminar"; item: any; diasCalc?: number; aniosCalc?: number } | null>(null);
  const [inputModal, setInputModal] = useState("");
  
  const [editNumero, setEditNumero] = useState("");
  const [editDepto, setEditDepto] = useState("");
  const [editFechaIngreso, setEditFechaIngreso] = useState("");

  const [nombre, setNombre] = useState("");
  const [fechaIngreso, setFechaIngreso] = useState("");
  const [diasActuales, setDiasActuales] = useState<number | "">("");
  const [numeroEmpleado, setNumeroEmpleado] = useState("");
  const [departamento, setDepartamento] = useState("");

  const { data: datosVacaciones, isLoading: cargando } = useQuery({
    queryKey: ["vacaciones_erp", usuario?.uid, esAdmin],
    enabled: !!usuario,
    queryFn: async () => {
      let listaUsers: Usuario[] = [];
      try {
        const snapUsers = await getDocs(collection(db, "users"));
        listaUsers = snapUsers.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<Usuario, "uid">) }));
      } catch (e) {
        console.error("Error cargando users de Firebase:", e);
      }

      const sincronizarConUsers = async (listaRegs: any[]) => {
        if (listaUsers.length === 0) return listaRegs;
        return Promise.all(
          listaRegs.map(async (r) => {
            const uOrig =
              listaUsers.find((u) => r.user_id && u.uid === r.user_id) ||
              listaUsers.find((u) => u.noEmpleado && String(u.noEmpleado).trim() === String(r.numero_empleado || "").trim()) ||
              listaUsers.find((u) => u.nombre && u.nombre.toLowerCase().trim() === String(r.empleado_nombre || "").toLowerCase().trim());

            if (!uOrig) return r;
            const nombreOficial = uOrig.nombre || r.empleado_nombre;
            const noEmpOficial = (uOrig.noEmpleado || r.numero_empleado || "").trim();
            const deptoOficial = (uOrig.departamento || r.departamento || "").trim();
            const uidOficial = uOrig.uid;

            if (
              r.empleado_nombre !== nombreOficial ||
              String(r.numero_empleado || "").trim() !== noEmpOficial ||
              String(r.departamento || "").trim() !== deptoOficial ||
              r.user_id !== uidOficial
            ) {
              await supabase
                .from("vacaciones_registros")
                .update({ empleado_nombre: nombreOficial, numero_empleado: noEmpOficial, departamento: deptoOficial, user_id: uidOficial })
                .eq("id", r.id);
              return { ...r, empleado_nombre: nombreOficial, numero_empleado: noEmpOficial, departamento: deptoOficial, user_id: uidOficial };
            }
            return r;
          })
        );
      };

      let regsLimpios: any[] = [];
      if (esAdmin) {
        const { data: regs } = await supabase.from("vacaciones_registros").select("*").order("creado_en", { ascending: true });
        regsLimpios = await sincronizarConUsers(regs || []);
      } else {
        let { data: regs } = await supabase.from("vacaciones_registros").select("*").eq("user_id", usuario!.uid).order("creado_en", { ascending: true });
        if ((!regs || regs.length === 0) && (usuario!.noEmpleado || usuario!.nombre)) {
          const { data: todos } = await supabase.from("vacaciones_registros").select("*").is("user_id", null);
          const encontrado = (todos || []).find(
            (r) =>
              (usuario!.noEmpleado && String(r.numero_empleado).trim() === String(usuario!.noEmpleado).trim()) ||
              (usuario!.nombre && r.empleado_nombre?.toLowerCase().trim() === usuario!.nombre.toLowerCase().trim())
          );
          if (encontrado) regs = [encontrado];
        }
        regsLimpios = await sincronizarConUsers(regs || []);
      }

      const { data: sols } = await supabase.from("vacaciones_solicitudes").select("*").order("fecha_inicio", { ascending: true });
      const solsNormalizadas = (sols || []).map((s) => {
        const uOrig =
          listaUsers.find((u) => s.empleado_id && u.uid === s.empleado_id) ||
          listaUsers.find((u) => u.noEmpleado && String(u.noEmpleado).trim() === String(s.numero_empleado || "").trim()) ||
          listaUsers.find((u) => u.nombre && u.nombre.toLowerCase().trim() === String(s.empleado_nombre || "").toLowerCase().trim());
        if (!uOrig) return s;
        return {
          ...s,
          empleado_nombre: uOrig.nombre || s.empleado_nombre,
          departamento: (uOrig.departamento || s.departamento || "").trim(),
          numero_empleado: (uOrig.noEmpleado || s.numero_empleado || "").trim(),
        };
      });

      return { registros: regsLimpios, solicitudes: solsNormalizadas, usuariosSistema: listaUsers };
    },
  });

  const registros = datosVacaciones?.registros ?? [];
  const solicitudes = datosVacaciones?.solicitudes ?? [];
  const usuariosSistema = datosVacaciones?.usuariosSistema ?? [];
  const cargarDatos = () => queryClient.invalidateQueries({ queryKey: ["vacaciones_erp"] });

  const miRegistro =
    registros.find((r) => usuario?.noEmpleado && String(r.numero_empleado).trim() === String(usuario.noEmpleado).trim()) ||
    registros.find((r) => usuario?.nombre && r.empleado_nombre?.toLowerCase().includes(usuario.nombre.toLowerCase())) ||
    (!esAdmin ? registros.find((r) => r.user_id === usuario?.uid) : undefined);

  const exportarSaldosExcel = () => {
    if (registros.length === 0) { toast.warning("No hay saldos para exportar."); return; }
    const filas = registros.map((r) => ({
      "No. Empleado": r.numero_empleado || "-",
      "Empleado": r.empleado_nombre,
      "Departamento": r.departamento || "-",
      "Fecha Ingreso": r.fecha_ingreso || "-",
      "Días Disponibles": Number(r.dias_actuales ?? 0),
    }));
    const ws = XLSX.utils.json_to_sheet(filas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Saldos");
    XLSX.writeFile(wb, `Saldos_Vacaciones_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success("Archivo Excel de saldos descargado.");
  };

  const exportarAuditoriaExcel = () => {
    if (solicitudes.length === 0) { toast.warning("No hay solicitudes para exportar."); return; }
    const filas = [...solicitudes]
      .sort((a, b) => b.fecha_inicio.localeCompare(a.fecha_inicio))
      .map((s) => ({
        "No. Empleado": s.numero_empleado || "-",
        "Empleado": s.empleado_nombre,
        "Departamento": s.departamento || "-",
        "Tipo": s.tipo,
        "Fecha Inicio": s.fecha_inicio,
        "Fecha Fin": s.fecha_fin,
        "Días": Number(s.dias ?? 0),
        "Cubre A": s.comentarios || "-",
        "Estatus": s.estatus || "ACTIVA",
        "Motivo Cancelación": s.motivo_cancelacion || "",
        "Cancelado Por": s.cancelado_por || "",
      }));
    const ws = XLSX.utils.json_to_sheet(filas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Auditoria");
    XLSX.writeFile(wb, `Auditoria_Vacaciones_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success("Archivo Excel de auditoría descargado.");
  };
  useEffect(() => {
    if (usuario) {
      setNombre(usuario.nombre || "");
      setNumeroEmpleado(usuario.noEmpleado || "");
      setDepartamento(usuario.departamento || "");
    }
  }, [usuario]);

  const handleGuardar = async () => {
    if (!usuario || !nombre || !fechaIngreso || diasActuales === "") return;
    
    const { error } = await supabase.from("vacaciones_registros").insert({
      empleado_nombre: nombre,
      fecha_ingreso: fechaIngreso,
      dias_actuales: Number(diasActuales),
      numero_empleado: numeroEmpleado,
      departamento: departamento,
      user_id: uidSeleccionado || (esAdmin && nombre.toLowerCase() !== (usuario.nombre || "").toLowerCase() ? null : usuario.uid),
      creado_por: usuario.email,
      proximo_aniversario: "2026-01-01"
    });

    if (!error) {
      setNombre(""); setFechaIngreso(""); setDiasActuales(""); setNumeroEmpleado(""); setDepartamento(""); setUidSeleccionado("");
      setMostrarFormNuevo(false);
      cargarDatos();
    } else {
      toast.error("Error al guardar: " + error.message);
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
      toast.error("Error al guardar: " + error.message);
    }
  };

  const handleSumarAnio = (r: any) => {
    const ingreso = new Date(r.fecha_ingreso + "T12:00:00");
    const hoy = new Date();
    let anios = hoy.getFullYear() - ingreso.getFullYear();
    if (hoy.getMonth() < ingreso.getMonth() || (hoy.getMonth() === ingreso.getMonth() && hoy.getDate() < ingreso.getDate())) {
      anios--;
    }
    const antiguedad = Math.max(1, anios);
    const diasAgregar = diasPorAnio(antiguedad);
    setModalAccion({ tipo: "sumar", item: r, diasCalc: diasAgregar, aniosCalc: antiguedad });
  };

  const handleDescontarDias = (r: any) => {
    setInputModal("");
    setModalAccion({ tipo: "descontar", item: r });
  };

  const handleCancelarSolicitud = (s: any) => {
    if (s.estatus === "CANCELADA") return;
    setInputModal("");
    setModalAccion({ tipo: "cancelar", item: s });
  };

  const handleEliminarRegistro = (r: any) => {
    setModalAccion({ tipo: "eliminar", item: r });
  };

  const ejecutarModalAccion = async () => {
    if (!modalAccion) return;
    const { tipo, item, diasCalc } = modalAccion;

    if (tipo === "sumar" && diasCalc) {
      const { error } = await supabase.from("vacaciones_registros").update({ dias_actuales: Number(item.dias_actuales) + diasCalc }).eq("id", item.id);
      if (!error) { toast.success(`Se sumaron ${diasCalc} días a ${item.empleado_nombre}.`); cargarDatos(); }
      else toast.error("Error al sumar días: " + error.message);
      setModalAccion(null);
      return;
    }

    if (tipo === "descontar") {
      const cant = Number(inputModal);
      if (isNaN(cant) || cant <= 0) { toast.warning("Ingresa un número válido mayor a 0."); return; }
      const nuevoSaldo = Math.max(0, Number(item.dias_actuales) - cant);
      const { error } = await supabase.from("vacaciones_registros").update({ dias_actuales: nuevoSaldo }).eq("id", item.id);
      if (!error) { toast.success(`Se descontaron ${cant} día(s) a ${item.empleado_nombre}.`); cargarDatos(); }
      else toast.error("Error al descontar: " + error.message);
      setModalAccion(null);
      return;
    }

    if (tipo === "cancelar") {
      if (!inputModal.trim()) { toast.warning("Debes escribir un motivo para poder cancelar la solicitud."); return; }
      const { error } = await supabase
        .from("vacaciones_solicitudes")
        .update({
          estatus: "CANCELADA",
          motivo_cancelacion: inputModal.trim(),
          cancelado_por: usuario?.nombre || usuario?.email || "Sistema",
          cancelado_en: new Date().toISOString(),
        })
        .eq("id", item.id);

      if (error) { toast.error("Error al cancelar la solicitud: " + error.message); return; }

      if (item.tipo === "VACACIONES") {
        const regEmp = registros.find(
          (r) =>
            (item.empleado_id && r.user_id === item.empleado_id) ||
            (item.numero_empleado && String(r.numero_empleado).trim() === String(item.numero_empleado).trim())
        ) || miRegistro;

        if (regEmp) {
          await supabase
            .from("vacaciones_registros")
            .update({ dias_actuales: Number(regEmp.dias_actuales) + Number(item.dias) })
            .eq("id", regEmp.id);
        }
      }
      toast.success("Solicitud cancelada correctamente.");
      setModalAccion(null);
      cargarDatos();
      return;
    }

    if (tipo === "eliminar") {
      const { error } = await supabase.from("vacaciones_registros").delete().eq("id", item.id);
      if (!error) { toast.success("Registro eliminado."); cargarDatos(); }
      else toast.error("Error al eliminar: " + error.message);
      setModalAccion(null);
    }
  };

  const solicitudesActivas = solicitudes.filter((s) => s.estatus !== "CANCELADA");

  const eventosCalendario = solicitudesActivas.map((s) => {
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
    for (let i = 0; i < solicitudesActivas.length; i++) {
      for (let j = i + 1; j < solicitudesActivas.length; j++) {
        const a = solicitudesActivas[i];
        const b = solicitudesActivas[j];
        if (a.departamento === b.departamento && a.departamento) {
          const aInicio = new Date(a.fecha_inicio).getTime();
          const aFin = new Date(a.fecha_fin).getTime();
          const bInicio = new Date(b.fecha_inicio).getTime();
          const bFin = new Date(b.fecha_fin).getTime();
          if (aInicio <= bFin && aFin >= bInicio) {
            traslapes.push(`¡Alerta! ${a.empleado_nombre} y ${b.empleado_nombre} se traslapan en el depto ${a.departamento}.`);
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
          {esAdmin && (
            <button onClick={() => setVista("auditoria")} className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${vista === "auditoria" ? "bg-white shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>
              Historial Global
            </button>
          )}
        </div>
      </div>

      {modalSolicitud && (
        <ModalSolicitud 
          onClose={() => { setModalSolicitud(null); cargarDatos(); }} 
          datosEmpleado={{
            ...modalSolicitud,
            turno:
              usuariosSistema.find(
                (u) =>
                  (modalSolicitud.user_id && u.uid === modalSolicitud.user_id) ||
                  (modalSolicitud.numero_empleado && String(u.noEmpleado).trim() === String(modalSolicitud.numero_empleado).trim())
              )?.turno || (modalSolicitud.user_id === usuario?.uid ? usuario?.turno : "") || "",
          }} 
          nombreAutorizado={
            modalSolicitud.user_id === usuario?.uid 
              ? (usuario?.nombre || usuario?.email?.split("@")[0] || modalSolicitud.empleado_nombre)
              : modalSolicitud.empleado_nombre
          } 
        />
      )}
      {modalHistorial && <ModalHistorial onClose={() => setModalHistorial(null)} empleado={modalHistorial} onActualizado={cargarDatos} />}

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
          {miRegistro && (
            <div className="bg-white p-6 rounded-lg shadow-sm border border-slate-200 mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-6 flex-1 w-full">
                <div>
                  <span className="block text-xs text-slate-500">Empleado</span>
                  <span className="font-bold text-slate-800">{miRegistro.empleado_nombre}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">No. Empleado</span>
                  <span className="font-medium text-slate-700">{miRegistro.numero_empleado || "-"}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Departamento</span>
                  <span className="font-medium text-slate-700">{miRegistro.departamento || "-"}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Fecha Ingreso</span>
                  <span className="font-medium text-slate-700">{miRegistro.fecha_ingreso || "-"}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">Días Disponibles</span>
                  <span className="inline-block bg-green-100 text-green-800 font-bold px-3 py-0.5 rounded-full">{miRegistro.dias_actuales}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleAbrirEditar(miRegistro)}
                  className="flex items-center gap-1.5 text-sm bg-slate-700 text-white px-3 py-2 rounded-md hover:bg-slate-800"
                >
                  <Edit className="w-4 h-4" /> Editar
                </button>
                <button
                  onClick={() => setModalSolicitud(miRegistro)}
                  className="flex items-center gap-1.5 text-sm bg-blue-600 text-white px-3 py-2 rounded-md hover:bg-blue-700"
                >
                  <FileText className="w-4 h-4" /> Solicitar
                </button>
              </div>
            </div>
          )}

          {(!miRegistro || (esAdmin && mostrarFormNuevo)) && (
          <div id="form-nuevo-empleado" className="bg-white p-6 rounded-lg shadow-sm border border-slate-200 mb-8">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">{miRegistro ? "Registrar Saldo de Otro Empleado" : "Registrar mi Saldo Inicial"}</h2>
              {miRegistro && (
                <button onClick={() => setMostrarFormNuevo(false)} className="text-slate-500 hover:text-red-600">
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium mb-1">Empleado (Users)</label>
                {esAdmin && miRegistro ? (
                  <select
                    value={uidSeleccionado}
                    onChange={(e) => {
                      const uid = e.target.value;
                      setUidSeleccionado(uid);
                      const u = usuariosSistema.find((item) => item.uid === uid);
                      if (u) {
                        setNombre(u.nombre || "");
                        setNumeroEmpleado(u.noEmpleado || "");
                        setDepartamento(u.departamento || "");
                      } else {
                        setNombre("");
                        setNumeroEmpleado("");
                        setDepartamento("");
                      }
                    }}
                    className="w-full p-2 border rounded-md bg-white"
                  >
                    <option value="">-- Seleccionar usuario --</option>
                    {usuariosSistema
                      .filter((u) => !registros.some((r) => r.user_id === u.uid || (u.noEmpleado && String(r.numero_empleado).trim() === String(u.noEmpleado).trim())))
                      .sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""))
                      .map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.nombre} {u.noEmpleado ? `(No. ${u.noEmpleado})` : ""}
                        </option>
                      ))}
                  </select>
                ) : (
                  <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} className="w-full p-2 border rounded-md" />
                )}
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
                <label className="block text-sm font-medium mb-1">Días Actuales</label>
                <input type="number" value={diasActuales} onChange={(e) => setDiasActuales(e.target.value === "" ? "" : Number(e.target.value))} className="w-full p-2 border rounded-md" />
              </div>
            </div>
            <button onClick={handleGuardar} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700">
              <Save className="w-4 h-4" /> Guardar Registro
            </button>
          </div>
          )}

          {!esAdmin && registros.length === 0 && (
            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 text-sm text-blue-700 mb-6 rounded">
              <strong>¡Aún no tienes registro!</strong> Por favor, llena el formulario de arriba con tus datos para poder generar solicitudes de vacaciones.
            </div>
          )}

          {!esAdmin && miRegistro && (
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-4 border-b flex justify-between items-center bg-slate-50">
                <h2 className="text-xl font-semibold flex items-center gap-2">
                  <History className="w-5 h-5 text-blue-600" /> Mi Historial de Solicitudes
                </h2>
              </div>
              {solicitudes.filter((s) => s.empleado_id === usuario?.uid || (usuario?.noEmpleado && String(s.numero_empleado).trim() === String(usuario.noEmpleado).trim())).length === 0 ? (
                <p className="text-center text-slate-500 py-10 text-sm">Aún no tienes solicitudes registradas.</p>
              ) : (
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-100 border-b border-slate-200">
                    <tr>
                      <th className="p-4">Fechas</th>
                      <th className="p-4">Tipo</th>
                      <th className="p-4 text-center">Días</th>
                      <th className="p-4">Estatus / Auditoría</th>
                      <th className="p-4 text-center">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {solicitudes
                      .filter((s) => s.empleado_id === usuario?.uid || (usuario?.noEmpleado && String(s.numero_empleado).trim() === String(usuario.noEmpleado).trim()))
                      .sort((a, b) => b.fecha_inicio.localeCompare(a.fecha_inicio))
                      .map((s) => {
                        const cancelada = s.estatus === "CANCELADA";
                        return (
                          <tr key={s.id} className={`border-t border-slate-200 ${cancelada ? "bg-red-50/50" : "hover:bg-slate-50"}`}>
                            <td className={`p-4 font-medium ${cancelada ? "line-through text-slate-400" : "text-slate-700"}`}>
                              {s.fecha_inicio} <span className="text-slate-400 mx-1">al</span> {s.fecha_fin}
                              {s.comentarios && <div className="text-xs text-slate-500 font-normal no-underline">Cubre: {s.comentarios}</div>}
                            </td>
                            <td className="p-4">
                              <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                                s.tipo === "VACACIONES" ? "bg-blue-100 text-blue-700" :
                                s.tipo === "PERMISO" ? "bg-orange-100 text-orange-700" :
                                "bg-purple-100 text-purple-700"
                              }`}>
                                {s.tipo}
                              </span>
                            </td>
                            <td className={`p-4 text-center font-bold ${cancelada ? "line-through text-slate-400" : "text-slate-700"}`}>{s.dias}</td>
                            <td className="p-4">
                              {cancelada ? (
                                <div>
                                  <span className="inline-block bg-red-100 text-red-700 text-xs font-bold px-2 py-0.5 rounded-full">
                                    CANCELADA
                                  </span>
                                  <div className="text-xs text-red-700 mt-1">
                                    <strong>Motivo:</strong> {s.motivo_cancelacion || "Sin motivo"}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    Por: {s.cancelado_por || "-"}
                                  </div>
                                </div>
                              ) : (
                                <span className="inline-block bg-green-100 text-green-700 text-xs font-bold px-2 py-0.5 rounded-full">
                                  ACTIVA
                                </span>
                              )}
                            </td>
                            <td className="p-4 flex justify-center gap-2">
                              {!cancelada ? (
                                <>
                                  <button
                                    onClick={() => imprimirFormatoSolicitud({
                                      numeroEmpleado: miRegistro.numero_empleado,
                                      nombreEmpleado: miRegistro.empleado_nombre,
                                      departamento: miRegistro.departamento,
                                      fechaIngreso: miRegistro.fecha_ingreso,
                                      tipo: s.tipo,
                                      dias: s.dias,
                                      fechaInicio: s.fecha_inicio,
                                      fechaFin: s.fecha_fin,
                                      cubreA: s.comentarios,
                                    })}
                                    className="flex items-center gap-1 text-xs bg-blue-600 text-white px-3 py-1.5 rounded hover:bg-blue-700"
                                    title="Reimprimir formato PDF"
                                  >
                                    <Printer className="w-3.5 h-3.5" /> Reimprimir
                                  </button>
                                  <button
                                    onClick={() => handleCancelarSolicitud(s)}
                                    className="flex items-center gap-1 text-xs bg-red-600 text-white px-3 py-1.5 rounded hover:bg-red-700"
                                    title="Cancelar con motivo y quitar del calendario"
                                  >
                                    <Ban className="w-3.5 h-3.5" /> Cancelar
                                  </button>
                                </>
                              ) : (
                                <span className="text-xs text-slate-400 italic">Cancelada</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {esAdmin && (
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
            <div className="p-4 border-b flex justify-between items-center bg-slate-50">
              <h2 className="text-xl font-semibold flex items-center gap-2">
                <Users className="w-5 h-5"/> Saldos del Equipo
              </h2>
              <button
                onClick={() => {
                  setUidSeleccionado("");
                  setNombre("");
                  setNumeroEmpleado("");
                  setDepartamento("");
                  setFechaIngreso("");
                  setDiasActuales("");
                  setMostrarFormNuevo(true);
                  setTimeout(() => document.getElementById('form-nuevo-empleado')?.scrollIntoView({ behavior: 'smooth' }), 50);
                }}
                className="text-sm bg-green-600 text-white px-3 py-1.5 rounded-md hover:bg-green-700"
              >
                + Nuevo Empleado
              </button>
            </div>

            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 border-b border-slate-200">
                <tr>
                  <th className="p-4">Empleado</th>
                  <th className="p-4 text-center">Días Disponibles</th>
                  <th className="p-4 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {registros.map((r) => (
                  <tr key={r.id} className="border-t border-slate-200 hover:bg-slate-50">
                    <td className="p-4 font-medium">
                      {r.empleado_nombre}
                      <div className="text-xs text-slate-500">No. {r.numero_empleado || '-'} | Depto: {r.departamento || '-'}</div>
                    </td>
                    <td className="p-4 text-center">
                      <span className="bg-green-100 text-green-800 font-bold px-3 py-1 rounded-full">{r.dias_actuales}</span>
                    </td>
                    <td className="p-4 flex flex-wrap justify-center gap-2">
                      <button onClick={() => handleAbrirEditar(r)} className="flex items-center gap-1 text-xs bg-slate-600 text-white px-2 py-1.5 rounded hover:bg-slate-700" title="Editar datos">
                        <Edit className="w-3 h-3" /> Datos
                      </button>
                      <button onClick={() => setModalSolicitud(r)} className="flex items-center gap-1 text-xs bg-blue-600 text-white px-3 py-1.5 rounded hover:bg-blue-700">
                        <FileText className="w-3 h-3" /> Formato
                      </button>
                      <button onClick={() => setModalHistorial(r)} className="flex items-center gap-1 text-xs bg-slate-200 text-slate-700 px-3 py-1.5 rounded hover:bg-slate-300">
                        Historial
                      </button>
                      <button onClick={() => handleSumarAnio(r)} className="text-xs bg-purple-600 hover:bg-purple-700 text-white px-2 py-1.5 rounded" title="Sumar Año"><Gift className="w-3 h-3" /></button>
                      <button onClick={() => handleDescontarDias(r)} className="text-xs bg-orange-500 hover:bg-orange-600 text-white px-2 py-1.5 rounded" title="Descontar Días"><MinusCircle className="w-3 h-3" /></button>
                      <button onClick={() => handleEliminarRegistro(r)} className="text-xs bg-red-600 hover:bg-red-700 text-white px-2 py-1.5 rounded" title="Eliminar Registro"><Trash2 className="w-3 h-3" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </>
      )}

      {esAdmin && vista === "auditoria" && (
        <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b flex justify-between items-center bg-slate-50">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-blue-600" /> Auditoría Global de Solicitudes ({solicitudes.length})
            </h2>
            <button onClick={exportarAuditoriaExcel} className="flex items-center gap-1.5 text-sm bg-emerald-600 text-white px-3 py-1.5 rounded-md hover:bg-emerald-700"><FileSpreadsheet className="w-4 h-4" /> Exportar Excel</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 border-b border-slate-200">
                <tr>
                  <th className="p-4">Empleado</th>
                  <th className="p-4">Periodo</th>
                  <th className="p-4">Tipo</th>
                  <th className="p-4 text-center">Días</th>
                  <th className="p-4">Estatus / Motivo Cancelación</th>
                  <th className="p-4 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {[...solicitudes]
                  .sort((a, b) => b.fecha_inicio.localeCompare(a.fecha_inicio))
                  .map((s) => {
                    const cancelada = s.estatus === "CANCELADA";
                    const regEmp = registros.find(
                      (r) =>
                        (s.empleado_id && r.user_id === s.empleado_id) ||
                        (s.numero_empleado && String(r.numero_empleado).trim() === String(s.numero_empleado).trim())
                    );
                    return (
                      <tr key={s.id} className={`border-t border-slate-200 ${cancelada ? "bg-red-50/50" : "hover:bg-slate-50"}`}>
                        <td className="p-4 font-medium">
                          {s.empleado_nombre}
                          <div className="text-xs text-slate-500">No. {s.numero_empleado || "-"} | Depto: {s.departamento || "-"}</div>
                        </td>
                        <td className={`p-4 font-medium ${cancelada ? "line-through text-slate-400" : "text-slate-700"}`}>
                          {s.fecha_inicio} <span className="text-slate-400 mx-1">al</span> {s.fecha_fin}
                          {s.comentarios && <div className="text-xs text-slate-500 font-normal no-underline">Cubre: {s.comentarios}</div>}
                        </td>
                        <td className="p-4">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            s.tipo === "VACACIONES" ? "bg-blue-100 text-blue-700" :
                            s.tipo === "PERMISO" ? "bg-orange-100 text-orange-700" :
                            "bg-purple-100 text-purple-700"
                          }`}>
                            {s.tipo}
                          </span>
                        </td>
                        <td className={`p-4 text-center font-bold ${cancelada ? "line-through text-slate-400" : "text-slate-700"}`}>{s.dias}</td>
                        <td className="p-4">
                          {cancelada ? (
                            <div>
                              <span className="inline-block bg-red-100 text-red-700 text-xs font-bold px-2 py-0.5 rounded-full">
                                CANCELADA
                              </span>
                              <div className="text-xs text-red-700 mt-1">
                                <strong>Motivo:</strong> {s.motivo_cancelacion || "Sin motivo"}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Por: {s.cancelado_por || "-"} {s.cancelado_en ? `(${new Date(s.cancelado_en).toLocaleDateString()})` : ""}
                              </div>
                            </div>
                          ) : (
                            <span className="inline-block bg-green-100 text-green-700 text-xs font-bold px-2 py-0.5 rounded-full">
                              ACTIVA
                            </span>
                          )}
                        </td>
                        <td className="p-4 flex justify-center gap-2">
                          {!cancelada ? (
                            <>
                              <button
                                onClick={() => imprimirFormatoSolicitud({
                                  numeroEmpleado: regEmp?.numero_empleado || s.numero_empleado,
                                  nombreEmpleado: regEmp?.empleado_nombre || s.empleado_nombre,
                                  departamento: regEmp?.departamento || s.departamento,
                                  fechaIngreso: regEmp?.fecha_ingreso,
                                  tipo: s.tipo,
                                  dias: s.dias,
                                  fechaInicio: s.fecha_inicio,
                                  fechaFin: s.fecha_fin,
                                  cubreA: s.comentarios,
                                })}
                                className="flex items-center gap-1 text-xs bg-blue-600 text-white px-2.5 py-1.5 rounded hover:bg-blue-700"
                              >
                                <Printer className="w-3.5 h-3.5" /> Reimprimir
                              </button>
                              <button
                                onClick={() => handleCancelarSolicitud(s)}
                                className="flex items-center gap-1 text-xs bg-red-600 text-white px-2.5 py-1.5 rounded hover:bg-red-700"
                              >
                                <Ban className="w-3.5 h-3.5" /> Cancelar
                              </button>
                            </>
                          ) : (
                            <span className="text-xs text-slate-400 italic">Auditada</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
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
                toast.info(`${data.empleado_nombre} (${data.tipo})`, { description: `${data.dias} días — Del ${data.fecha_inicio} al ${data.fecha_fin}` });
              }}
            />
          </div>
        </div>
      )}
      {modalAccion && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-bold text-lg text-slate-800">
                {modalAccion.tipo === "cancelar" && "Cancelar Solicitud"}
                {modalAccion.tipo === "descontar" && "Descontar Días"}
                {modalAccion.tipo === "sumar" && "Sumar Días por Aniversario"}
                {modalAccion.tipo === "eliminar" && "Eliminar Registro"}
              </h3>
              <button onClick={() => setModalAccion(null)} className="text-slate-500 hover:text-red-600"><X className="w-5 h-5" /></button>
            </div>

            {modalAccion.tipo === "cancelar" && (
              <>
                <p className="text-sm text-slate-600 mb-3">
                  Periodo: <strong>{modalAccion.item.fecha_inicio}</strong> al <strong>{modalAccion.item.fecha_fin}</strong> ({modalAccion.item.dias} día(s)).
                </p>
                <label className="block text-sm font-medium mb-1">Motivo obligatorio de cancelación</label>
                <textarea
                  rows={3}
                  value={inputModal}
                  onChange={(e) => setInputModal(e.target.value)}
                  placeholder="Ej. Cambio de fecha autorizado..."
                  className="w-full p-2 border rounded-md text-sm mb-4"
                  autoFocus
                />
              </>
            )}

            {modalAccion.tipo === "descontar" && (
              <>
                <p className="text-sm text-slate-600 mb-3">
                  Empleado: <strong>{modalAccion.item.empleado_nombre}</strong> (Saldo actual: <strong>{modalAccion.item.dias_actuales}</strong> días).
                </p>
                <label className="block text-sm font-medium mb-1">Cantidad de días a descontar</label>
                <input
                  type="number"
                  min="1"
                  value={inputModal}
                  onChange={(e) => setInputModal(e.target.value)}
                  placeholder="Ej. 1"
                  className="w-full p-2 border rounded-md text-sm mb-4"
                  autoFocus
                />
              </>
            )}

            {modalAccion.tipo === "sumar" && (
              <p className="text-sm text-slate-700 mb-5">
                ¿Sumar <strong>{modalAccion.diasCalc} días</strong> por aniversario ({modalAccion.aniosCalc} año(s) de antigüedad) a <strong>{modalAccion.item.empleado_nombre}</strong>?
              </p>
            )}

            {modalAccion.tipo === "eliminar" && (
              <p className="text-sm text-slate-700 mb-5">
                ¿Seguro que deseas eliminar el registro de <strong>{modalAccion.item.empleado_nombre}</strong> (No. {modalAccion.item.numero_empleado || "-"})? Esta acción no se puede deshacer.
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button onClick={() => setModalAccion(null)} className="px-4 py-2 text-sm rounded-md bg-slate-200 hover:bg-slate-300 text-slate-700">
                Volver
              </button>
              <button
                onClick={ejecutarModalAccion}
                className={`px-4 py-2 text-sm rounded-md text-white font-semibold ${
                  modalAccion.tipo === "cancelar" || modalAccion.tipo === "eliminar"
                    ? "bg-red-600 hover:bg-red-700"
                    : modalAccion.tipo === "descontar"
                    ? "bg-orange-600 hover:bg-orange-700"
                    : "bg-purple-600 hover:bg-purple-700"
                }`}
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}