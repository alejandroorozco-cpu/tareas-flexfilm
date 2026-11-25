import { FormularioBitacora } from './components/FormularioBitacora';
import { TablaBitacoraVales } from './components/TablaBitacoraVales';
import { useBitacoraVales } from './hooks/useBitacoraVales';

export function PaginaBitacoraVales() {
  const {
    registrosFiltrados,
    empleadosMap,
    cargando,
    busqueda,
    setBusqueda,
    filtroEstado,
    setFiltroEstado,
    crearRegistro,
    registrarEmpleado,
    actualizarComentario,
    cambiarEstado,
  } = useBitacoraVales();

  return (
    <div className="space-y-6">
      <FormularioBitacora
        empleadosMap={empleadosMap}
        onRegistrarEmpleado={registrarEmpleado}
        onCrearRegistro={crearRegistro}
      />

      <TablaBitacoraVales
        registros={registrosFiltrados}
        cargando={cargando}
        busqueda={busqueda}
        setBusqueda={setBusqueda}
        filtroEstado={filtroEstado}
        setFiltroEstado={setFiltroEstado}
        onActualizarComentario={actualizarComentario}
        onCambiarEstado={cambiarEstado}
      />
    </div>
  );
}