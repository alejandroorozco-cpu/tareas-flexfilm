import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { CalendarDays, Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RolTurno } from "@/types/rol_turnos";

import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";

export function PaginaRolTurnos() {
  const [cargando, setCargando] = useState(true);
  const [datos, setDatos] = useState<RolTurno[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);

  async function cargarDatos() {
    setCargando(true);
    try {
      const anio = new Date().getFullYear(); // 2026
      
      // Quitamos el límite por defecto y filtramos por el año actual
      const { data, error } = await supabase
        .from("rol_turnos")
        .select("*")
        .gte("fecha", `${anio}-01-01`)
        .lte("fecha", `${anio}-12-31`)
        .order("fecha", { ascending: true })
        .limit(10000); // Forzamos a traer más de 1000

      if (error) throw error;
      setDatos(data || []);
    } catch (e: any) {
      toast.error("Error al cargar rol: " + e.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarDatos();
  }, [refreshKey]);

  // Convertir los registros a eventos de FullCalendar
  const eventosCalendario = datos
    .filter((d) => d.turno !== "D") // No mostrar descansos
    .map((d) => {
      let color = "#2563eb"; // Azul para A
      let textColor = "#ffffff";
      if (d.turno === "B") color = "#16a34a"; // Verde
      if (d.turno === "C") color = "#ca8a04"; // Amarillo oscuro

      return {
        id: d.id.toString(),
        title: `${d.empleado} - ${d.turno}`, 
        start: d.fecha, 
        allDay: true,
        backgroundColor: color,
        borderColor: "transparent",
        textColor: textColor,
        extendedProps: { ...d },
      };
    });

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1400px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
            <CalendarDays className="w-8 h-8 text-slate-400" />
            Rol de Turnos
          </h1>
          <p className="text-slate-500 mt-1">Calendario de guardias del personal de almacén</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setRefreshKey(prev => prev + 1)} 
            className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition text-slate-600 text-sm font-semibold shadow-sm"
          >
            <RefreshCw className={cn("w-4 h-4", cargando && "animate-spin")} />
            Actualizar
          </button>
        </div>
      </div>

      {/* Calendario */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 relative min-h-[600px]">
        {cargando && (
          <div className="absolute inset-0 bg-white/80 z-10 flex items-center justify-center gap-2 text-slate-500 font-semibold rounded-2xl">
            <Loader2 className="w-6 h-6 animate-spin text-brand" /> Cargando calendario...
          </div>
        )}
        
        <FullCalendar
          plugins={[dayGridPlugin, interactionPlugin]}
          initialView="dayGridMonth"
          locale="es"
          events={eventosCalendario}
          headerToolbar={{ 
            left: 'prev,next today', 
            center: 'title', 
            right: 'dayGridMonth,dayGridWeek' 
          }}
          buttonText={{ today: 'Hoy', month: 'Mes', week: 'Semana' }}
          height="auto"
          eventClick={(info) => {
            const data = info.event.extendedProps;
            toast.info(
              <div className="space-y-1">
                <p className="font-bold text-sm">Empleado: {data.empleado}</p>
                <p className="text-xs">Turno: <b>{data.turno}</b></p>
                <p className="text-xs">Horario: {data.hora_inicio} - {data.hora_fin}</p>
                <p className="text-xs text-slate-500 mt-1">{data.fecha}</p>
              </div>,
              { duration: 4000 }
            );
          }}
        />
      </div>

      {/* Leyenda */}
      <div className="flex flex-wrap items-center gap-4 text-sm font-semibold text-slate-700 bg-white p-4 rounded-xl border border-slate-200 w-fit shadow-sm">
        <div className="flex items-center gap-2"><div className="w-4 h-4 rounded bg-[#2563eb]" /> Turno A (7am - 3pm)</div>
        <div className="flex items-center gap-2"><div className="w-4 h-4 rounded bg-[#16a34a]" /> Turno B (3pm - 11pm)</div>
        <div className="flex items-center gap-2"><div className="w-4 h-4 rounded bg-[#ca8a04]" /> Turno C (11pm - 7am)</div>
        <div className="flex items-center gap-2 text-slate-400 italic ml-4">* Los días de descanso no se muestran.</div>
      </div>
    </div>
  );
}
