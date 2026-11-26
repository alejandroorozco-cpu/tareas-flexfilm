import { useEffect } from 'react';
import { RefreshCw, ClipboardList } from 'lucide-react';
import { useValesManuales } from './hooks/useValesManuales';
import { FormularioValeManual } from './components/FormularioValeManual';
import { TablaHistorialVales } from './components/TablaHistorialVales';

export function PaginaValesManuales() {
  const {
    valesFiltrados,
    estadisticas,
    empleadosMap,
    catalogos,
    agregarOpcionCatalogo,
    cargando,
    busqueda,
    setBusqueda,
    filtroEstado,
    setFiltroEstado,
    fechaDesde,
    setFechaDesde,
    fechaHasta,
    setFechaHasta,
    ordenAscendente,
    setOrdenAscendente,
    crearVale,
    registrarEmpleado,
    actualizarComentario,
    cambiarEstadoVale,
    recargarVales,
  } = useValesManuales();

  const { total, abiertos, cerrados } = estadisticas;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const folioParam = (params.get('vale') || params.get('folio') || '').trim();
    if (folioParam && !busqueda) {
      setBusqueda(folioParam);
    }
  }, [busqueda, setBusqueda]);

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-sm">
            <ClipboardList className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Vales Manuales de Almacén</h1>
            <p className="text-xs text-slate-500">
              Módulo aislado · Total: <strong>{total}</strong> · Abiertos: <strong>{abiertos}</strong> · Cerrados: <strong>{cerrados}</strong>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void recargarVales()}
          className="px-3.5 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Actualizar
        </button>
      </div>

      <FormularioValeManual
        empleadosMap={empleadosMap}
        catalogos={catalogos}
        onAgregarCatalogo={agregarOpcionCatalogo}
        onRegistrarEmpleado={registrarEmpleado}
        onCrearVale={crearVale}
      />

      <TablaHistorialVales
        vales={valesFiltrados}
        cargando={cargando}
        busqueda={busqueda}
        setBusqueda={setBusqueda}
        filtroEstado={filtroEstado}
        setFiltroEstado={setFiltroEstado}
        fechaDesde={fechaDesde}
        setFechaDesde={setFechaDesde}
        fechaHasta={fechaHasta}
        setFechaHasta={setFechaHasta}
        ordenAscendente={ordenAscendente}
        setOrdenAscendente={setOrdenAscendente}
        onActualizarComentario={actualizarComentario}
        onCambiarEstado={cambiarEstadoVale}
      />
    </div>
  );
}