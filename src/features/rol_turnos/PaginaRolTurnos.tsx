import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { Calendar, Loader2, RefreshCw, AlertTriangle, FileSpreadsheet, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RolTurno } from "@/types/rol_turnos";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

interface UsuarioFirebase {
  uid: string;
  nombre?: string;
  noEmpleado?: string;
  departamento?: string;
}

interface EmpleadoRolVinculado {
  claveRol: string;       // El nombre corto tal como viene en rol_turnos (ej. "Armando")
  nombreOficial: string;  // El nombre completo desde Firebase users
  uid?: string;
  noEmpleado?: string;
}

const normalizarTexto = (txt?: string) =>
  (txt || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export function PaginaRolTurnos() {
  const queryClient = useQueryClient();
  const hoy = new Date();
  const [mesActual, setMesActual] = useState(hoy.getMonth());
  const [anioActual, setAnioActual] = useState(hoy.getFullYear());
  const [busqueda, setBusqueda] = useState("");

  const mesStr = String(mesActual + 1).padStart(2, "0");
  const diasEnMes = new Date(anioActual, mesActual + 1, 0).getDate();
  const inicioMes = `${anioActual}-${mesStr}-01`;
  const finMes = `${anioActual}-${mesStr}-${String(diasEnMes).padStart(2, "0")}`;
  const fechaHoyStr = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;

  const { data, isLoading: cargando, isFetching } = useQuery({
    queryKey: ["rol_turnos_erp", anioActual, mesActual],
    queryFn: async () => {
      const [snapUsers, resRol, resVac] = await Promise.all([
        getDocs(collection(db, "users")),
        supabase
          .from("rol_turnos")
          .select("*")
          .gte("fecha", inicioMes)
          .lte("fecha", finMes)
          .order("fecha", { ascending: true }),
        supabase
          .from("vacaciones_solicitudes")
          .select("*")
          .neq("estatus", "CANCELADA")
          .lte("fecha_inicio", finMes)
          .gte("fecha_fin", inicioMes),
      ]);

      if (resRol.error) throw resRol.error;
      if (resVac.error) throw resVac.error;

      const usuariosFirebase: UsuarioFirebase[] = snapUsers.docs.map((d) => ({
        uid: d.id,
        ...(d.data() as Omit<UsuarioFirebase, "uid">),
      }));

      return {
        usuariosFirebase,
        datos: (resRol.data || []) as RolTurno[],
        vacaciones: resVac.data || [],
      };
    },
  });

  const usuariosFirebase = data?.usuariosFirebase ?? [];
  const datos = data?.datos ?? [];
  const vacaciones = data?.vacaciones ?? [];

  const refrescarDatos = () => queryClient.invalidateQueries({ queryKey: ["rol_turnos_erp"] });

  const diasArray = useMemo(() => Array.from({ length: diasEnMes }, (_, i) => i + 1), [diasEnMes]);

  // Vincula SOLO los empleados presentes en rol_turnos con su registro oficial en Firebase users
  const empleadosVinculados = useMemo(() => {
    const clavesUnicas = Array.from(new Set(datos.map((d) => d.empleado.trim()))).sort((a, b) => a.localeCompare(b));

    const lista: EmpleadoRolVinculado[] = clavesUnicas.map((claveRol) => {
      const claveNorm = normalizarTexto(claveRol);

      // 1. Coincidencia exacta por nombre completo
      // 2. Coincidencia por primer nombre o palabra completa dentro del nombre en Firebase
      const matchFirebase =
        usuariosFirebase.find((u) => normalizarTexto(u.nombre) === claveNorm) ||
        usuariosFirebase.find((u) => {
          const palabras = normalizarTexto(u.nombre).split(/\s+/);
          return palabras[0] === claveNorm || palabras.includes(claveNorm);
        });

      return {
        claveRol,
        nombreOficial: matchFirebase?.nombre || claveRol,
        uid: matchFirebase?.uid,
        noEmpleado: matchFirebase?.noEmpleado,
      };
    });

    if (!busqueda.trim()) return lista;
    const q = normalizarTexto(busqueda);
    return lista.filter(
      (emp) =>
        normalizarTexto(emp.nombreOficial).includes(q) ||
        normalizarTexto(emp.claveRol).includes(q) ||
        normalizarTexto(emp.noEmpleado).includes(q)
    );
  }, [datos, usuariosFirebase, busqueda]);

  const mapaTurnos = useMemo(() => {
    const mapa = new Map<string, RolTurno>();
    for (const d of datos) {
      mapa.set(`${normalizarTexto(d.empleado)}|${d.fecha}`, d);
    }
    return mapa;
  }, [datos]);

  const getColorTurno = (turno: string) => {
    if (turno === "A") return "bg-blue-100 text-blue-800 font-bold border border-blue-200";
    if (turno === "B") return "bg-green-100 text-green-800 font-bold border border-green-200";
    if (turno === "C") return "bg-amber-100 text-amber-800 font-bold border border-amber-200";
    return "bg-slate-100 text-slate-400 font-bold border border-slate-200";
  };

  // Cruza vacaciones SOLO para los empleados del rol vinculados con Firebase (hoy o fechas futuras)
  const obtenerVacacionActiva = (emp: EmpleadoRolVinculado, fechaStr: string) => {
    if (fechaStr < fechaHoyStr) return undefined;

    const nombreOficialNorm = normalizarTexto(emp.nombreOficial);
    const claveRolNorm = normalizarTexto(emp.claveRol);

    return vacaciones.find((v: any) => {
      if (fechaStr < v.fecha_inicio || fechaStr > v.fecha_fin) return false;

      // Coincidencia directa por UID de Firebase
      if (emp.uid && v.empleado_id && v.empleado_id === emp.uid) return true;

      // Coincidencia por número de empleado
      if (emp.noEmpleado && v.numero_empleado && String(emp.noEmpleado).trim() === String(v.numero_empleado).trim()) {
        return true;
      }

      // Coincidencia por nombre oficial de Firebase
      const vacNombreNorm = normalizarTexto(v.empleado_nombre);
      return vacNombreNorm === nombreOficialNorm || vacNombreNorm.split(/\s+/)[0] === claveRolNorm;
    });
  };

  const exportarRolExcel = () => {
    if (empleadosVinculados.length === 0) {
      toast.warning("No hay datos de rol de turnos para exportar en este mes.");
      return;
    }

    const filas = empleadosVinculados.map((emp) => {
      const fila: Record<string, string> = {
        "No. Empleado": emp.noEmpleado || "-",
        Empleado: emp.nombreOficial,
      };
      for (const dia of diasArray) {
        const fechaDia = `${anioActual}-${mesStr}-${String(dia).padStart(2, "0")}`;
        const reg = mapaTurnos.get(`${normalizarTexto(emp.claveRol)}|${fechaDia}`);
        const vac = obtenerVacacionActiva(emp, fechaDia);
        const turnoTexto = reg ? reg.turno : "-";

        fila[`Día ${dia}`] = vac ? `${turnoTexto} (VAC: ${vac.tipo})` : turnoTexto;
      }
      return fila;
    });

    const ws = XLSX.utils.json_to_sheet(filas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `${MESES[mesActual]}_${anioActual}`);
    XLSX.writeFile(wb, `Rol_Turnos_${MESES[mesActual]}_${anioActual}.xlsx`);
    toast.success("Rol de turnos exportado a Excel.");
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <Calendar className="w-8 h-8 text-blue-600" />
            Rol de Turnos
          </h1>
          <p className="text-slate-500 mt-1">Personal vinculado con Firebase y aviso de vacaciones activas o próximas</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Buscador */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar empleado..."
              className="pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-blue-500/30 bg-white"
            />
          </div>

          {/* Selector de Mes */}
          <select
            value={mesActual}
            onChange={(e) => setMesActual(Number(e.target.value))}
            className="px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500/30 font-semibold text-slate-700 bg-white text-sm"
          >
            {MESES.map((mes, idx) => (
              <option key={idx} value={idx}>{mes}</option>
            ))}
          </select>

          {/* Selector de Año */}
          <select
            value={anioActual}
            onChange={(e) => setAnioActual(Number(e.target.value))}
            className="px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500/30 font-semibold text-slate-700 bg-white text-sm"
          >
            {[hoy.getFullYear() - 1, hoy.getFullYear(), hoy.getFullYear() + 1].map((yr) => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>

          {/* Exportar Excel */}
          <button
            onClick={exportarRolExcel}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition text-sm font-semibold shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" /> Excel
          </button>

          {/* Refrescar */}
          <button
            onClick={refrescarDatos}
            title="Actualizar rol"
            className="p-2.5 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition text-slate-600"
          >
            <RefreshCw className={cn("w-4 h-4", (cargando || isFetching) && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* Tabla */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        {cargando ? (
          <div className="p-12 flex items-center justify-center gap-2 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin" /> Cargando rol y vinculando con Firebase...
          </div>
        ) : empleadosVinculados.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <p>{busqueda ? "No hay empleados que coincidan con la búsqueda." : "No hay turnos registrados para este mes."}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead className="bg-slate-100 border-b border-slate-300">
                <tr>
                  <th className="px-4 py-3 text-left sticky left-0 bg-slate-100 z-10 shadow-[1px_0_0_0_#e2e8f0] min-w-[230px]">
                    Empleado ({empleadosVinculados.length})
                  </th>
                  {diasArray.map((dia) => {
                    const fechaCol = `${anioActual}-${mesStr}-${String(dia).padStart(2, "0")}`;
                    const esHoy = fechaCol === fechaHoyStr;
                    return (
                      <th
                        key={dia}
                        className={cn(
                          "px-1 py-3 text-center min-w-[38px] font-bold",
                          esHoy ? "bg-blue-600 text-white" : "text-slate-600"
                        )}
                      >
                        {dia}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {empleadosVinculados.map((emp) => (
                  <tr key={emp.claveRol} className="hover:bg-slate-50/80">
                    <td className="px-4 py-2.5 sticky left-0 bg-white z-10 shadow-[1px_0_0_0_#e2e8f0]">
                      <div className="font-semibold text-slate-800 leading-tight">{emp.nombreOficial}</div>
                      <div className="text-[11px] text-slate-400">
                        Rol: {emp.claveRol}{emp.noEmpleado ? ` · No. ${emp.noEmpleado}` : ""}
                      </div>
                    </td>
                    {diasArray.map((dia) => {
                      const fechaDia = `${anioActual}-${mesStr}-${String(dia).padStart(2, "0")}`;
                      const esHoy = fechaDia === fechaHoyStr;
                      const registro = mapaTurnos.get(`${normalizarTexto(emp.claveRol)}|${fechaDia}`);
                      const vacacion = obtenerVacacionActiva(emp, fechaDia);

                      if (vacacion) {
                        const etiquetaEstado = fechaDia === fechaHoyStr ? "Hoy de vacaciones" : "Estará de vacaciones";
                        return (
                          <td key={dia} className={cn("px-1 py-2 text-center", esHoy && "bg-blue-50/50")}>
                            <div
                              onClick={() =>
                                toast.info(`${emp.nombreOficial} — ${etiquetaEstado}`, {
                                  description: `${vacacion.tipo} del ${vacacion.fecha_inicio} al ${vacacion.fecha_fin}${registro ? ` (Turno programado: ${registro.turno})` : ""}`,
                                })
                              }
                              className="w-8 h-8 mx-auto rounded-md flex flex-col items-center justify-center bg-red-100 text-red-600 border border-red-300 font-bold shadow-sm cursor-pointer leading-none"
                              title={`${etiquetaEstado}: ${vacacion.tipo}${registro ? ` | Turno programado: ${registro.turno}` : ""}`}
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                              {registro && <span className="text-[9px] font-extrabold mt-0.5">{registro.turno}</span>}
                            </div>
                          </td>
                        );
                      }

                      return (
                        <td key={dia} className={cn("px-1 py-2 text-center", esHoy && "bg-blue-50/50")}>
                          {registro ? (
                            <div
                              className={cn("w-8 h-8 mx-auto rounded-md flex items-center justify-center text-xs", getColorTurno(registro.turno))}
                              title={`${registro.hora_inicio} - ${registro.hora_fin}`}
                            >
                              {registro.turno}
                            </div>
                          ) : (
                            <div className="w-8 h-8 mx-auto rounded-md bg-slate-50 text-slate-200 flex items-center justify-center text-xs">
                              -
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Leyenda */}
      <div className="flex flex-wrap items-center gap-4 text-sm font-semibold text-slate-700 bg-white p-4 rounded-xl border border-slate-200 w-fit shadow-sm">
        <div className="flex items-center gap-2"><div className="w-4 h-4 rounded bg-blue-100 border border-blue-300" /> Turno A (7am - 3pm)</div>
        <div className="flex items-center gap-2"><div className="w-4 h-4 rounded bg-green-100 border border-green-300" /> Turno B (3pm - 11pm)</div>
        <div className="flex items-center gap-2"><div className="w-4 h-4 rounded bg-amber-100 border border-amber-300" /> Turno C (11pm - 7am)</div>
        <div className="flex items-center gap-2"><div className="w-4 h-4 rounded bg-slate-100 border border-slate-300" /> Descanso</div>
        <div className="flex items-center gap-2 ml-2 pl-4 border-l border-slate-300">
          <div className="w-4 h-4 rounded bg-red-100 border border-red-400 flex items-center justify-center text-red-600"><AlertTriangle className="w-3 h-3" /></div>
          Está o estará de vacaciones (muestra turno cubierto)
        </div>
      </div>
    </div>
  );
}