// src/features/empaque/components/VistaInventarioERP.tsx
import { useState, useEffect, useMemo } from "react";
import { Search, Loader2, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { listarInventarioERP, type RegistroERP } from "../services/erpApi";
import { SelectorColumnas } from "./SelectorColumnas";

const COLUMNAS_DEFAULT = [
  "order_number",
  "customer_name",
  "film_type",
  "width",
  "length_mtrs",
  "total_stock",
];

const STORAGE_KEY = "empaque_erp_columnas_visibles";
const FILAS_POR_PAGINA = 100;

export function VistaInventarioERP() {
  const [datos, setDatos] = useState<RegistroERP[]>([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  
  // Paginación
  const [paginaActual, setPaginaActual] = useState(1);

  // Selección persistente (usamos el ID de la fila)
  const [seleccionados, setSeleccionados] = useState<Set<number>>(new Set());

  const [columnasVisibles, setColumnasVisibles] = useState<string[]>(() => {
    const guardadas = localStorage.getItem(STORAGE_KEY);
    return guardadas ? JSON.parse(guardadas) : COLUMNAS_DEFAULT;
  });

  useEffect(() => {
    async function cargar() {
      setCargando(true);
      try {
        const res = await listarInventarioERP();
        setDatos(res);
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : "Error desconocido";
        toast.error("Error al cargar el ERP: " + msg);
      } finally {
        setCargando(false);
      }
    }
    cargar();
  }, []);

  const todasLasColumnas = datos.length > 0 ? Object.keys(datos[0]) : COLUMNAS_DEFAULT;

  const guardarColumnas = (nuevas: string[]) => {
    setColumnasVisibles(nuevas);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nuevas));
  };

  // 1. Filtrar
  const filtrados = useMemo(() => {
    return datos.filter((row) =>
      columnasVisibles.some((col) =>
        String(row[col] || "").toLowerCase().includes(busqueda.toLowerCase())
      )
    );
  }, [datos, busqueda, columnasVisibles]);

  // 2. Paginar
  const totalPaginas = Math.ceil(filtrados.length / FILAS_POR_PAGINA);
  const inicio = (paginaActual - 1) * FILAS_POR_PAGINA;
  const fin = inicio + FILAS_POR_PAGINA;
  const paginaDatos = filtrados.slice(inicio, fin);

  // Resetear página al buscar
  useEffect(() => {
    setPaginaActual(1);
  }, [busqueda]);

  // --- Lógica de selección ---
  const toggleSeleccion = (id: number) => {
    const nuevo = new Set(seleccionados);
    if (nuevo.has(id)) nuevo.delete(id);
    else nuevo.add(id);
    setSeleccionados(nuevo);
  };

  const toggleTodosPagina = () => {
    const idsPagina = paginaDatos.map((r) => r.id!).filter(Boolean);
    const todosSeleccionados = idsPagina.every((id) => seleccionados.has(id));
    
    const nuevo = new Set(seleccionados);
    if (todosSeleccionados) {
      idsPagina.forEach((id) => nuevo.delete(id));
    } else {
      idsPagina.forEach((id) => nuevo.add(id));
    }
    setSeleccionados(nuevo);
  };

  if (cargando) {
    return (
      <div className="flex justify-center items-center h-64 text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Barra de herramientas */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar en las columnas visibles..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full pl-10 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/30 outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          {seleccionados.size > 0 && (
            <span className="text-sm font-semibold text-brand bg-brand/10 px-3 py-1.5 rounded-lg">
              {seleccionados.size} seleccionados
            </span>
          )}
          <SelectorColumnas
            todasLasColumnas={todasLasColumnas}
            columnasVisibles={columnasVisibles}
            onGuardar={guardarColumnas}
          />
        </div>
      </div>

      {/* Tabla dinámica */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
        <table className="w-full text-sm text-left whitespace-nowrap">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr className="text-xs font-bold uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3 w-10 text-center">
                <input
                  type="checkbox"
                  checked={paginaDatos.length > 0 && paginaDatos.every((r) => seleccionados.has(r.id!))}
                  onChange={toggleTodosPagina}
                  className="w-4 h-4 text-brand rounded border-slate-300 focus:ring-brand cursor-pointer"
                />
              </th>
              {columnasVisibles.map((col) => (
                <th key={col} className="px-4 py-3">
                  {col.replace(/_/g, " ")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginaDatos.length === 0 ? (
              <tr>
                <td
                  colSpan={columnasVisibles.length + 1}
                  className="px-4 py-8 text-center text-slate-500"
                >
                  No hay registros en el ERP o no coinciden con la búsqueda.
                </td>
              </tr>
            ) : (
              paginaDatos.map((row) => {
                const isSelected = seleccionados.has(row.id!);
                return (
                  <tr 
                    key={row.id} 
                    className={`transition-colors ${isSelected ? 'bg-brand/5 hover:bg-brand/10' : 'hover:bg-slate-50'}`}
                  >
                    <td className="px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSeleccion(row.id!)}
                        className="w-4 h-4 text-brand rounded border-slate-300 focus:ring-brand cursor-pointer"
                      />
                    </td>
                    {columnasVisibles.map((col) => {
                      const val = row[col];
                      return (
                        <td key={col} className="px-4 py-3 text-slate-700">
                          {val !== null && val !== undefined && val !== ""
                            ? String(val)
                            : "—"}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Controles de Paginación */}
      <div className="flex flex-col sm:flex-row items-center justify-between text-sm text-slate-500 bg-white p-4 rounded-xl border border-slate-200">
        <div>
          Mostrando <span className="font-semibold text-slate-900">{paginaDatos.length}</span> de{" "}
          <span className="font-semibold text-slate-900">{filtrados.length}</span> registros
        </div>
        
        <div className="flex items-center gap-2 mt-4 sm:mt-0">
          <button
            onClick={() => setPaginaActual((p) => Math.max(1, p - 1))}
            disabled={paginaActual === 1}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          
          <span className="font-medium text-slate-700">
            Página {paginaActual} de {totalPaginas || 1}
          </span>
          
          <button
            onClick={() => setPaginaActual((p) => Math.min(totalPaginas, p + 1))}
            disabled={paginaActual === totalPaginas || totalPaginas === 0}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}