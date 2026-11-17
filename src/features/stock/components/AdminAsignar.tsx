import { useState, useEffect } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { supabase } from "@/lib/supabase";
import { inventarioService } from "../utils/inventarioService";
import { stockSupabaseService } from "../utils/stockSupabaseService";
import { toast } from "sonner";
import type { ItemInventario } from "../utils/typesStock";
import { MapPin, CheckCircle2, Loader2, Play } from "lucide-react";

interface UsuarioFirebase {
  id: string;
  nombre: string;
  email: string;
}

export function AdminAsignar({ adminId, refreshTrigger = 0, onDataChanged }: { adminId: string; refreshTrigger?: number; onDataChanged?: () => void }) {
  const [usuarios, setUsuarios] = useState<UsuarioFirebase[]>([]);
  const [usuarioSeleccionado, setUsuarioSeleccionado] = useState<string>("");
  
  const [searchTerm, setSearchTerm] = useState("");
  const [resultados, setResultados] = useState<ItemInventario[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [asignando, setAsignando] = useState(false);
  const [cargandoPlan, setCargandoPlan] = useState(false);

  // Estados para las asignaciones visuales
  const [asignaciones, setAsignaciones] = useState<any[]>([]);
  const [filtroAsignaciones, setFiltroAsignaciones] = useState("");
  const [paginaAsignaciones, setPaginaAsignaciones] = useState(1);
  const [filasPorPagina] = useState(100);

  useEffect(() => {
    const fetchUsuarios = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, "users"));
        const lista: UsuarioFirebase[] = [];
        querySnapshot.forEach((doc) => {
          const data = doc.data();
          if (data.email) {
            lista.push({ id: doc.id, nombre: data.nombre || data.email.split("@")[0], email: data.email });
          }
        });
        lista.sort((a, b) => a.nombre.localeCompare(b.nombre));
        setUsuarios(lista);
      } catch (err) {
        console.error("Error cargando usuarios:", err);
        toast.error("Error al cargar la lista de usuarios");
      }
    };
    fetchUsuarios();
    cargarAsignaciones();
  }, [refreshTrigger]);

  const cargarAsignaciones = async () => {
    try {
      let data: any[] = [];
      let from = 0;
      const PAGE = 1000;
      let hasMore = true;
      while (hasMore) {
        const { data: chunk, error } = await supabase
          .from('tareas_inventario')
          .select('usuario_email, locator_sugerido, organization_code, estado, item_code')
          .range(from, from + PAGE - 1);
        if (error) throw error;
        const rows = chunk || [];
        data = [...data, ...rows];
        hasMore = rows.length === PAGE;
        from += PAGE;
      }

      if (data.length > 0) {
        // Agrupar únicamente por locator físico (consolidando orgs y mostrando el dueño principal)
        const map: Record<string, any> = {};
        data.forEach(t => {
          const loc = (t.locator_sugerido || "SIN LOCATOR").trim().toUpperCase();
          if (!map[loc]) {
            map[loc] = {
              locator_sugerido: loc,
              usuariosCount: {} as Record<string, number>,
              orgsSet: new Set<string>(),
              total: 0,
              completados: 0
            };
          }
          const email = (t.usuario_email || "").trim();
          if (email) {
            map[loc].usuariosCount[email] = (map[loc].usuariosCount[email] || 0) + 1;
          }
          if (t.organization_code) {
            map[loc].orgsSet.add(t.organization_code.trim().toUpperCase());
          }
          map[loc].total++;
          if (t.estado === 'COMPLETADO') map[loc].completados++;
        });

        const listaConsolidada = Object.values(map).map((item: any) => {
          const entries = Object.entries(item.usuariosCount as Record<string, number>);
          entries.sort((a, b) => b[1] - a[1]);
          const duenoPrincipal = entries.length > 0 ? entries[0][0] : "";
          const orgsLista = Array.from(item.orgsSet as Set<string>).sort().join(", ");
          return {
            usuario_email: duenoPrincipal,
            locator_sugerido: item.locator_sugerido,
            organization_code: orgsLista,
            total: item.total,
            completados: item.completados
          };
        });

        setAsignaciones(listaConsolidada.sort((a: any, b: any) => a.locator_sugerido.localeCompare(b.locator_sugerido)));
      }
    } catch (e) {
      console.error(e);
    }
  };

  const buscarItems = async () => {
    if (!searchTerm.trim()) return;
    setBuscando(true);
    try {
      const results = await stockSupabaseService.search(searchTerm);
      setResultados(results);
      if (results.length === 0) {
        toast.error("No se encontraron artículos");
      }
    } catch (e) {
      console.error(e);
      toast.error("Error al buscar artículos");
    } finally {
      setBuscando(false);
    }
  };

  const asignarTarea = async (item: ItemInventario) => {
    if (!usuarioSeleccionado) {
      toast.error("Primero selecciona a un usuario");
      return;
    }
    
    const userEmail = usuarios.find(u => u.id === usuarioSeleccionado)?.email || "";
    
    setAsignando(true);
    try {
      await inventarioService.asignarTarea({
        usuario_id: usuarioSeleccionado,
        usuario_email: userEmail,
        item_code: item.code,
        item_descripcion: item.descripcion,
        locator_sugerido: item.locator,
        organization_code: item.orgCode,
        cantidad_erp: item.cantidadERP,
        estado: "PENDIENTE",
        creado_por: adminId
      });
      toast.success(`Tarea asignada a ${userEmail}`);
      cargarAsignaciones();
      onDataChanged?.();
    } catch (error) {
      console.error(error);
      toast.error("Error al asignar la tarea");
    } finally {
      setAsignando(false);
    }
  };

  const ejecutarPlanAutomatico = () => {
    toast("¿Asignar TODO el almacén?", {
      description: "Esto va a crear tareas para todos los artículos de una sola vez.",
      action: {
        label: "Confirmar",
        onClick: () => void ejecutarPlanAutomaticoConfirmado(),
      },
    });
  };

  const ejecutarPlanAutomaticoConfirmado = async () => {
    setCargandoPlan(true);
    try {
      const { data, error } = await supabase.functions.invoke("motor-stock", {
        body: { accion: "afinar" },
      });
      if (error) throw error;
      if (data && data.ok === false) throw new Error(data.error ?? "sin detalle");
      
      const r = data?.resumen;
      const robos = (r?.rebalanceros ?? []) as { de: string; a: string; locator: string; items: number }[];
      toast.success(
        r
          ? `✅ Afinado: ${r.tareas_creadas ?? 0} tareas nuevas en ${r.ubicaciones_asignadas ?? 0} ubicaciones.` +
            (robos.length > 0 ? ` Reparto: ${robos.map((x) => `${x.locator} de ${x.de} a ${x.a}`).join("; ")}.` : "")
          : "Afinado.",
      );
      cargarAsignaciones();
      onDataChanged?.();
    } catch (e: any) {
      console.error(e);
      toast.error("Error al afinar tareas: " + e.message);
    } finally {
      setCargandoPlan(false);
    }
  };

  const asignacionesFiltradas = asignaciones.filter(a => 
    filtroAsignaciones === "" || 
    a.usuario_email?.toLowerCase().includes(filtroAsignaciones.toLowerCase()) || 
    a.locator_sugerido?.toLowerCase().includes(filtroAsignaciones.toLowerCase())
  );

  const totalPaginasAsignaciones = Math.ceil(asignacionesFiltradas.length / filasPorPagina);
  const asignacionesPaginadas = asignacionesFiltradas.slice(
    (paginaAsignaciones - 1) * filasPorPagina, 
    paginaAsignaciones * filasPorPagina
  );

  return (
    <div className="space-y-4">
      <div className="bg-emerald-50 border-2 border-emerald-500 rounded-xl p-4 mb-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-emerald-800">🚀 Motor de Asignación Automático</h2>
            <p className="text-sm text-emerald-600">Asigna a cada persona sus artículos del día según su meta del plan.</p>
          </div>
          <button
            onClick={ejecutarPlanAutomatico}
            disabled={cargandoPlan}
            className="px-6 py-3 bg-emerald-600 text-white font-bold rounded-xl shadow-lg hover:bg-emerald-700 transition disabled:opacity-50 flex items-center gap-2"
          >
            {cargandoPlan ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {cargandoPlan ? "Afinando…" : "✦ Asignar Todo"}
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="flex flex-col md:flex-row items-center justify-between gap-2 mb-4">
          <h2 className="text-lg font-bold text-blue-800 flex items-center gap-2">
            <MapPin className="w-5 h-5" />
            Ubicaciones Asignadas
          </h2>
          <input 
            type="text" 
            placeholder="Filtrar por usuario o locator (ej. SP-A01)..." 
            value={filtroAsignaciones}
            onChange={(e) => { setFiltroAsignaciones(e.target.value); setPaginaAsignaciones(1); }}
            className="w-full md:w-80 border border-slate-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500"
          />
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left">
                <th className="p-2 font-semibold text-slate-600">Usuario</th>
                <th className="p-2 font-semibold text-slate-600">Locator</th>
                <th className="p-2 font-semibold text-slate-600">Org</th>
                <th className="p-2 font-semibold text-slate-600 text-center">Avance</th>
                <th className="p-2 font-semibold text-slate-600 text-right">Artículos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {asignacionesPaginadas.map((a, i) => {
                const pct = a.total > 0 ? Math.round((a.completados / a.total) * 100) : 0;
                const completo = pct === 100;
                return (
                  <tr key={i} className="hover:bg-slate-50">
                    <td className="p-2 text-xs font-semibold capitalize text-slate-700 truncate max-w-[150px]">
                      {a.usuario_email?.split("@")[0] || "Sin asignar"}
                    </td>
                    <td className="p-2 font-mono text-xs font-bold text-blue-600">{a.locator_sugerido}</td>
                    <td className="p-2 text-xs text-slate-500">{a.organization_code}</td>
                    <td className="p-2 w-1/3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div 
                            className={`h-full rounded-full transition-all ${completo ? 'bg-green-500' : 'bg-blue-500'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className={`text-[10px] font-bold w-8 text-right ${completo ? 'text-green-600' : 'text-blue-600'}`}>
                          {pct}%
                        </span>
                      </div>
                    </td>
                    <td className="p-2 text-right text-xs">
                      <span className="font-bold text-slate-800">{a.completados}</span>
                      <span className="text-slate-400"> / {a.total}</span>
                    </td>
                  </tr>
                );
              })}
              {asignacionesPaginadas.length === 0 && (
                <tr><td colSpan={5} className="p-4 text-center text-slate-400">No hay asignaciones aún</td></tr>
              )}
            </tbody>
          </table>
        </div>
        
        {/* Controles de Paginación */}
        {totalPaginasAsignaciones > 1 && (
          <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-100 text-sm">
            <span className="text-slate-500 text-xs">
              Página {paginaAsignaciones} de {totalPaginasAsignaciones} ({asignacionesFiltradas.length} registros)
            </span>
            <div className="flex gap-2">
              <button 
                onClick={() => setPaginaAsignaciones(p => Math.max(1, p - 1))} 
                disabled={paginaAsignaciones === 1}
                className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-semibold"
              >
                Anterior
              </button>
              <button 
                onClick={() => setPaginaAsignaciones(p => Math.min(totalPaginasAsignaciones, p + 1))} 
                disabled={paginaAsignaciones === totalPaginasAsignaciones}
                className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-semibold"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
        <h2 className="text-lg font-bold text-blue-800 mb-2">📤 Asignar Tarea Manualmente</h2>
        <p className="text-sm text-blue-600 mb-4">Selecciona a un usuario, busca el artículo y envíalo a su lista de pendientes.</p>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Usuario Destino</label>
            <select 
              value={usuarioSeleccionado} 
              onChange={(e) => setUsuarioSeleccionado(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white outline-none focus:border-blue-500"
            >
              <option value="">— Selecciona un usuario —</option>
              {usuarios.map(u => <option key={u.id} value={u.id}>{u.nombre} ({u.email})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Buscar Artículo</label>
            <div className="flex gap-2">
              <input 
                value={searchTerm} 
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") buscarItems(); }}
                placeholder="Ej. SP5610273..."
                className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500 uppercase"
              />
              <button 
                onClick={buscarItems} 
                disabled={buscando}
                className="px-6 bg-slate-800 text-white rounded-lg font-bold disabled:opacity-50"
              >
                {buscando ? <Loader2 className="w-4 h-4 animate-spin" /> : "🔍"}
              </button>
            </div>
          </div>
        </div>

        {resultados.length > 0 && (
          <div className="mt-4 space-y-2 max-h-60 overflow-y-auto pr-1">
            {resultados.map((item) => (
              <div key={`${item.rowIndex}-${item.orgCode}`} className="flex justify-between items-center bg-white border border-slate-200 rounded-lg p-3">
                <div>
                  <div className="font-bold text-blue-600 text-sm">{item.code} <span className="text-xs font-normal text-slate-500">({item.orgCode})</span></div>
                  <div className="text-xs text-slate-600 line-clamp-1">{item.descripcion}</div>
                </div>
                <button 
                  onClick={() => asignarTarea(item)}
                  disabled={asignando || !usuarioSeleccionado}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg font-bold text-sm hover:bg-blue-700 disabled:opacity-50"
                >
                  Asignar
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}