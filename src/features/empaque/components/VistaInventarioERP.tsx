// src/features/empaque/components/VistaInventarioERP.tsx
import { useState, useEffect, useMemo } from "react";
import { Search, Loader2, ChevronLeft, ChevronRight, ArrowUpDown, ArrowDown, ArrowUp, Filter } from "lucide-react";
import { toast } from "sonner";
import { listarInventarioERP, type RegistroERP } from "../services/erpApi";
import { SelectorColumnas } from "./SelectorColumnas";

const COLUMNAS_DEFAULT = ["order_number", "customer_name", "film_type", "width", "length_mtrs", "total_stock"];
const STORAGE_KEY = "empaque_erp_columnas_visibles";
const FILAS_POR_PAGINA = 100;

type SortConfig = { key: string; direction: "asc" | "desc" } | null;

export function VistaInventarioERP() {
  const [datos, setDatos] = useState<RegistroERP[]>([]);
  const [cargando, setCargando] = useState(true);
  
  // Filtros y orden
  const [busquedaGlobal, setBusquedaGlobal] = useState("");
  const [filtrosColumna, setFiltrosColumna] = useState<Record<string, string>>({});
  const [sortConfig, setSortConfig] = useState<SortConfig>(null);

  // Paginación y selección
  const [paginaActual, setPaginaActual] = useState(1);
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

  // --- Lógica de filtrado y ordenamiento ---
  const procesarDatos = useMemo(() => {
    let resultado = [...datos];

    // 1. Filtro Global
    if (busquedaGlobal.trim()) {
      const b = busquedaGlobal.toLowerCase();
      resultado = resultado.filter((row) =>
        columnasVisibles.some((col) => String(row[col] || "").toLowerCase().includes(b))
      );
    }

    // 2. Filtros por Columna
    Object.entries(filtrosColumna).forEach(([col, filtro]) => {
      if (filtro.trim()) {
        resultado = resultado.filter((row) => 
          String(row[col] || "").toLowerCase().includes(filtro.toLowerCase())
        );
      }
    });

    // 3. Ordenamiento
    if (sortConfig) {
      const { key, direction } = sortConfig;
      resultado.sort((a, b) => {
        const valA = String(a[key] || "");
        const valB = String(b[key] || "");
        
        // Intento de ordenamiento numérico
        const numA = parseFloat(valA.replace(/,/g, ''));
        const numB = parseFloat(valB.replace(/,/g, ''));
        
        if (!isNaN(numA) && !isNaN(numB) && valA.trim() !== '' && valB.trim() !== '') {
            return direction === "asc" ? numA - numB : numB - numA;
        }
        
        // Ordenamiento alfabético
        const res = valA.localeCompare(valB);
        return direction === "asc" ? res : -res;
      });
    }

    return resultado;
  }, [datos, busquedaGlobal, filtrosColumna, sortConfig, columnasVisibles]);

  // Paginación sobre el resultado filtrado
  const totalPaginas = Math.ceil(procesarDatos.length / FILAS_POR_PAGINA);
  const inicio = (paginaActual - 1) * FILAS_POR_PAGINA;
  const paginaDatos = procesarDatos.slice(inicio, inicio + FILAS_POR_PAGINA);

  // Resetear página al cambiar filtros u orden
  useEffect(() => {
    setPaginaActual(1);
  }, [busquedaGlobal, filtrosColumna, sortConfig]);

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

  // --- Lógica de orden ---
  const handleSort = (key: string) => {
    let direction: "asc" | "desc" = "asc";
    if (sortConfig && sortConfig.key === key && sortConfig.direction === "asc") {
      direction = "desc";
    }
    setSortConfig({ key, direction });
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
      {/* Barra de herramientas superior */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar globalmente en las columnas visibles..."
            value={busquedaGlobal}
            onChange={(e) => setBusquedaGlobal(e.target.value)}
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
            {/* Fila de Títulos y Ordenamiento */}
            <tr className="text-xs font-bold uppercase tracking-wide text-slate-500 border-b border-slate-200">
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
                  <button 
                    onClick={() => handleSort(col)}
                    className="flex items-center gap-1 hover:text-brand transition-colors group uppercase"
                  >
                    {col.replace(/_/g, " ")}
                    {sortConfig?.key === col ? (
                      sortConfig.direction === "asc" ? <ArrowUp className="w-3 h-3 text-brand" /> : <ArrowDown className="w-3 h-3 text-brand" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-300 group-hover:text-slate-400" />
                    )}
                  </button>
                </th>
              ))}
            </tr>
            {/* Fila de Filtros por Columna */}
            <tr className="bg-white">
              <th className="px-4 py-1"></th>
              {columnasVisibles.map((col) => (
                <th key={`filtro-${col}`} className="px-2 py-1">
                  <div className="relative">
                    <Filter className="absolute left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-300" />
                    <input
                      type="text"
                      placeholder="Filtrar..."
                      value={filtrosColumna[col] || ""}
                      onChange={(e) => setFiltrosColumna({ ...filtrosColumna, [col]: e.target.value })}
                      className="w-full pl-6 pr-2 py-1 text-xs border border-slate-200 rounded outline-none focus:border-brand/50 focus:ring-1 focus:ring-brand/30 font-normal normal-case"
                    />
                  </div>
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
                  No hay registros que coincidan con los filtros.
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
          <span className="font-semibold text-slate-900">{procesarDatos.length}</span> registros (filtrados)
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