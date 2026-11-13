import { useState, useMemo, useEffect } from "react";

interface Props {
  headers: string[];
  rows: string[][];
}

const ROWS_POR_PAGINA = 50;

export function TablaConFiltros({ headers, rows }: Props) {
  const [searchTerm, setSearchTerm] = useState("");
  const [filtrosPorColumna, setFiltrosPorColumna] = useState<Record<number, string>>({});
  const [paginaActual, setPaginaActual] = useState(1);

  // 1. Aplicar filtros (a TODAS las filas)
  const filasFiltradas = useMemo(() => {
    return rows.filter(fila => {
      // Filtro global
      if (searchTerm.trim() !== "") {
        const term = searchTerm.toUpperCase().trim();
        const coincideGlobal = fila.some(celda => 
          (celda || "").toString().toUpperCase().includes(term)
        );
        if (!coincideGlobal) return false;
      }

      // Filtros por columna
      for (const [colIndexStr, valorFiltro] of Object.entries(filtrosPorColumna)) {
        if (!valorFiltro) continue;
        const colIndex = parseInt(colIndexStr, 10);
        const celda = (fila[colIndex] || "").toString();
        if (celda !== valorFiltro) return false;
      }

      return true;
    });
  }, [rows, searchTerm, filtrosPorColumna]);

  // 2. Resetear página al cambiar filtros
  useEffect(() => {
    setPaginaActual(1);
  }, [searchTerm, filtrosPorColumna]);

  // 3. Calcular filas de la página actual
  const totalPaginas = Math.ceil(filasFiltradas.length / ROWS_POR_PAGINA);
  const inicio = (paginaActual - 1) * ROWS_POR_PAGINA;
  const filasPagina = filasFiltradas.slice(inicio, inicio + ROWS_POR_PAGINA);

  // 4. Obtener valores únicos por columna para los dropdowns
  const valoresUnicos = useMemo(() => {
    const mapa: Record<number, string[]> = {};
    headers.forEach((_, i) => {
      const setValores = new Set<string>();
      rows.forEach(fila => {
        const val = (fila[i] || "").toString().trim();
        if (val) setValores.add(val);
      });
      if (setValores.size > 1 && setValores.size < 100) {
        mapa[i] = Array.from(setValores).sort();
      }
    });
    return mapa;
  }, [headers, rows]);

  const limpiarFiltros = () => {
    setSearchTerm("");
    setFiltrosPorColumna({});
  };

  const irAPagina = (p: number) => {
    if (p < 1 || p > totalPaginas) return;
    setPaginaActual(p);
  };

  // Generar números de página para mostrar
  const generarPaginas = () => {
    const paginas: (number | string)[] = [];
    if (totalPaginas <= 7) {
      for (let i = 1; i <= totalPaginas; i++) paginas.push(i);
    } else {
      paginas.push(1);
      if (paginaActual > 3) paginas.push("...");
      for (let i = Math.max(2, paginaActual - 1); i <= Math.min(totalPaginas - 1, paginaActual + 1); i++) {
        paginas.push(i);
      }
      if (paginaActual < totalPaginas - 2) paginas.push("...");
      paginas.push(totalPaginas);
    }
    return paginas;
  };

  return (
    <div className="flex flex-col h-full">
      {/* Barra de búsqueda y botón limpiar */}
      <div className="p-3 border-b border-slate-200 flex gap-2 items-center bg-slate-50">
        <input
          type="text"
          placeholder="🔍 Buscar en TODAS las páginas..."
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-blue-500"
        />
        {(searchTerm || Object.keys(filtrosPorColumna).length > 0) && (
          <button
            onClick={limpiarFiltros}
            className="px-3 py-1.5 bg-red-100 text-red-700 rounded-lg text-xs font-bold hover:bg-red-200"
          >
            ✕ Limpiar
          </button>
        )}
        <span className="text-xs text-slate-500 font-bold whitespace-nowrap">
          {filasFiltradas.length.toLocaleString()} / {rows.length.toLocaleString()}
        </span>
      </div>

      {/* Tabla */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-800 text-white sticky top-0 z-10">
            <tr>
              {headers.map((h, i) => (
                <th key={i} className="p-2 text-left">
                  <div className="flex flex-col gap-1">
                    <span>{h}</span>
                    {valoresUnicos[i] && (
                      <select
                        value={filtrosPorColumna[i] || ""}
                        onChange={e => setFiltrosPorColumna(prev => ({ ...prev, [i]: e.target.value }))}
                        className="bg-slate-700 text-white text-[10px] rounded px-1 py-0.5 outline-none w-full max-w-[120px]"
                      >
                        <option value="">Todos</option>
                        {valoresUnicos[i].map(v => (
                          <option key={v} value={v}>{v}</option>
                        ))}
                      </select>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filasPagina.length === 0 ? (
              <tr>
                <td colSpan={headers.length} className="p-8 text-center text-slate-400">
                  No hay resultados que coincidan con los filtros.
                </td>
              </tr>
            ) : (
              filasPagina.map((fila, i) => (
                <tr key={i} className="border-b border-slate-100 hover:bg-slate-50">
                  {fila.map((celda, j) => (
                    <td key={j} className="p-2 whitespace-nowrap">{celda}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Paginación */}
      {totalPaginas > 1 && (
        <div className="p-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs text-slate-600">
            Página {paginaActual} de {totalPaginas.toLocaleString()} · Mostrando {filasPagina.length} de {filasFiltradas.length.toLocaleString()}
          </span>
          <div className="flex gap-1">
            <button
              onClick={() => irAPagina(1)}
              disabled={paginaActual === 1}
              className="px-2 py-1 text-xs border border-slate-300 rounded bg-white hover:bg-slate-100 disabled:opacity-40"
            >
              ⏮️
            </button>
            <button
              onClick={() => irAPagina(paginaActual - 1)}
              disabled={paginaActual === 1}
              className="px-3 py-1 text-xs border border-slate-300 rounded bg-white hover:bg-slate-100 disabled:opacity-40"
            >
              ←
            </button>
            {generarPaginas().map((p, i) => (
              typeof p === "number" ? (
                <button
                  key={i}
                  onClick={() => irAPagina(p)}
                  className={`px-3 py-1 text-xs border rounded ${
                    paginaActual === p
                      ? "bg-blue-600 text-white border-blue-600 font-bold"
                      : "bg-white border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  {p}
                </button>
              ) : (
                <span key={i} className="px-2 py-1 text-xs text-slate-400">...</span>
              )
            ))}
            <button
              onClick={() => irAPagina(paginaActual + 1)}
              disabled={paginaActual === totalPaginas}
              className="px-3 py-1 text-xs border border-slate-300 rounded bg-white hover:bg-slate-100 disabled:opacity-40"
            >
              →
            </button>
            <button
              onClick={() => irAPagina(totalPaginas)}
              disabled={paginaActual === totalPaginas}
              className="px-2 py-1 text-xs border border-slate-300 rounded bg-white hover:bg-slate-100 disabled:opacity-40"
            >
              ⏭️
            </button>
          </div>
        </div>
      )}
    </div>
  );
}