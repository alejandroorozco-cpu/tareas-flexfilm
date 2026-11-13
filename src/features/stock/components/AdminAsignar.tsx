import { useState, useEffect } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { inventarioService } from "../utils/inventarioService";
import { buscarEnCacheInventario } from "../utils/cacheStock";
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

  const buscarItems = () => {
    if (!searchTerm.trim()) return;
    setBuscando(true);
    const local = buscarEnCacheInventario(searchTerm);
    if (local && local.length > 0) {
      const mapped = local.map((r, idx) => ({
        rowIndex: (r[9] as number) || (idx + 2),
        code: r[0]?.toString().trim() || '',
        descripcion: r[1]?.toString().trim() || '',
        unidad: r[2]?.toString().trim() || '',
        cantidadERP: parseFloat((r[3] as string) || "0") || 0,
        locator: r[4]?.toString().trim() || '',
        orgCode: r[5]?.toString().trim() || '',
        cantidadFisica: null,
        fechaCaducidad: '',
        estado: '',
        comentariosInv: '',
      }));
      setResultados(mapped);
    } else {
      setResultados([]);
      toast.error("No se encontraron artículos");
    }
    setBuscando(false);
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

  return (
    <div className="space-y-4">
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