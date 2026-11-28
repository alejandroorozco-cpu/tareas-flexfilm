import { Link2, Check } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormularioBitacora } from './components/FormularioBitacora';
import { TablaBitacoraVales } from './components/TablaBitacoraVales';
import { useBitacoraVales } from './hooks/useBitacoraVales';

export const obtenerLinkBitacoraPublica = () => `${window.location.origin}/bitacora-vales-publico`;

interface PaginaBitacoraValesProps {
  soloPublico?: boolean;
}

export function PaginaBitacoraVales({ soloPublico = false }: PaginaBitacoraValesProps) {
  const [copiado, setCopiado] = useState(false);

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
    catalogosBitacora,
    totalRegistros,
    pagina,
    setPagina,
    tamanoPagina,
  } = useBitacoraVales();

  const handleCopiarLink = async () => {
    const url = obtenerLinkBitacoraPublica();
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      toast.success('Link público de bitácora copiado');
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      toast.info(url);
    }
  };

  return (
    <div className="space-y-6">
      {!soloPublico && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleCopiarLink}
            className="px-3 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-semibold hover:bg-slate-900 inline-flex items-center gap-1.5"
          >
            {copiado ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
            {copiado ? 'Link copiado' : 'Copiar link público'}
          </button>
        </div>
      )}

      <FormularioBitacora
        empleadosMap={empleadosMap}
        onRegistrarEmpleado={registrarEmpleado}
        onCrearRegistro={crearRegistro}
        lineas={catalogosBitacora.lineas}
        areas={catalogosBitacora.areas}
        organizaciones={catalogosBitacora.organizaciones}
      />

      <TablaBitacoraVales
        totalRegistros={totalRegistros}
        paginaExterna={pagina}
        onCambiarPagina={setPagina}
        tamanoPaginaServidor={tamanoPagina}
        registros={registrosFiltrados}
        cargando={cargando}
        busqueda={busqueda}
        setBusqueda={setBusqueda}
        filtroEstado={filtroEstado}
        setFiltroEstado={setFiltroEstado}
        onActualizarComentario={actualizarComentario}
        onCambiarEstado={cambiarEstado}
        soloVisual={soloPublico}
      />
    </div>
  );
}