import { useState, useEffect } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { supabase } from "@/lib/supabase";
import { inventarioService } from "../utils/inventarioService";
import { stockSupabaseService } from "../utils/stockSupabaseService";
import { toast } from "sonner";
import type { ItemInventario } from "../utils/typesStock";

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
  }, [refreshTrigger]);

  const buscarItems = async () => {
    if (!searchTerm.trim()) return;
    setBuscando(true);
    try {
      // 🔥 Buscar directo en Supabase (sin caché)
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
      onDataChanged?.();
    } catch (error) {
      console.error(error);
      toast.error("Error al asignar la tarea");
    } finally {
      setAsignando(false);
    }
  };

  // Afinar tareas (motor v4, solo algoritmo, sin IA): reparte ubicaciones
  // COMPLETAS a todos hasta su mínimo del día. Si alguien terminó, le pasa
  // ubicaciones pendientes de quien va más cargado. Idempotente: si todos
  // ya están en su piso, no crea nada.
  const ejecutarPlanAutomatico = async () => {
    if (!confirm("¿Afinar tareas? El motor reparte ubicaciones completas a todos hasta su mínimo del día.")) return;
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
            (robos.length > 0 ? ` Reparto: ${robos.map((x) => `${x.locator} de ${x.de} a ${x.a}`).join("; ")}.` : "") +
            ((r.tareas_sin_uid?.length ?? 0) > 0 ? ` Sin UID: ${(r.tareas_sin_uid as string[]).join(", ")}.` : "")
          : "Afinado.",
      );
      onDataChanged?.();
    } catch (e: any) {
      console.error(e);
      toast.error("Error al afinar tareas: " + e.message);
    } finally {
      setCargandoPlan(false);
    }
  };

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
            {cargandoPlan ? "Afinando…" : "✦ Afinar tareas"}
          </button>
        </div>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
        <h2 className="text-lg font-bold text-blue-800 mb-2">📤 Asignar Tareas de Inventario</h2>
        <p className="text-sm text-blue-600 mb-4">Selecciona a un usuario, busca el artículo y envíalo a su lista de pendientes.</p>
        
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Usuario Destino</label>
          <select 
            value={usuarioSeleccionado} 
            onChange={(e) => setUsuarioSeleccionado(e.target.value)}
            className="w-full max-w-md border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white outline-none focus:border-blue-500"
          >
            <option value="">— Selecciona un usuario —</option>
            {usuarios.map(u => <option key={u.id} value={u.id}>{u.nombre} ({u.email})</option>)}
          </select>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <label className="block text-xs font-semibold text-slate-600 mb-1">Buscar Artículo (Código o Descripción)</label>
        <div className="flex gap-2 mb-4">
          <input 
            value={searchTerm} 
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") buscarItems(); }}
            placeholder="Ej. SP5610273 o Wire Harness..."
            className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500 uppercase"
          />
          <button 
            onClick={buscarItems} 
            disabled={buscando}
            className="px-6 bg-slate-800 text-white rounded-lg font-bold disabled:opacity-50"
          >
            🔍 Buscar
          </button>
        </div>

        {resultados.length > 0 && (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {resultados.map((item) => (
              <div key={`${item.rowIndex}-${item.orgCode}`} className="flex justify-between items-center bg-slate-50 border border-slate-200 rounded-lg p-3">
                <div>
                  <div className="font-bold text-blue-600">{item.code} <span className="text-xs font-normal text-slate-500">({item.orgCode})</span></div>
                  <div className="text-xs text-slate-600 line-clamp-1">{item.descripcion}</div>
                  <div className="text-[10px] text-slate-400 mt-1">📍 {item.locator || "Sin ubicación"} · ERP: {item.cantidadERP}</div>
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