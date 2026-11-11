// src/features/empaque/components/VistaInventarioERP.tsx
import { useState, useEffect } from "react";
import { Search, Loader2 } from "lucide-react";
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

export function VistaInventarioERP() {
  const [datos, setDatos] = useState<RegistroERP[]>([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  
  // Persistencia del orden y selección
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

  const filtrados = datos.filter((row) =>
    columnasVisibles.some((col) =>
      String(row[col] || "").toLowerCase().includes(busqueda.toLowerCase())
    )
  );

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
        <SelectorColumnas
          todasLasColumnas={todasLasColumnas}
          columnasVisibles={columnasVisibles}
          onGuardar={guardarColumnas}
        />
      </div>

      {/* Tabla dinámica */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
        <table className="w-full text-sm text-left whitespace-nowrap">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr className="text-xs font-bold uppercase tracking-wide text-slate-500">
              {/* Renderiza en el orden exacto del arreglo */}
              {columnasVisibles.map((col) => (
                <th key={col} className="px-4 py-3">
                  {col.replace(/_/g, " ")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtrados.length === 0 ? (
              <tr>
                <td
                  colSpan={columnasVisibles.length || 1}
                  className="px-4 py-8 text-center text-slate-500"
                >
                  No hay registros en el ERP o no coinciden con la búsqueda.
                </td>
              </tr>
            ) : (
              filtrados.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50 transition-colors">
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
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-slate-500 text-right">
        Mostrando {filtrados.length} registros
      </p>
    </div>
  );
}