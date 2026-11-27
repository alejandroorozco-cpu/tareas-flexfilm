import { useEffect } from 'react';
import { toast } from 'sonner';
import { RefreshCw, ClipboardList, Link2 } from 'lucide-react';
import { useValesManuales } from './hooks/useValesManuales';
import { FormularioValeManual } from './components/FormularioValeManual';
import { TablaHistorialVales } from './components/TablaHistorialVales';

interface PaginaValesManualesProps {
  soloPublico?: boolean;
}

export function PaginaValesManuales({ soloPublico = false }: PaginaValesManualesProps) {
  const {
    valesFiltrados,
    misVales,
    ultimoValeCreado,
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

  const obtenerLinkValesManuales = () => `${window.location.origin}/vales-manuales-publico`;

  const copiarLinkValesManuales = async () => {
    const url = obtenerLinkValesManuales();
    try {
      await navigator.clipboard.writeText(url);
      toast.success(`Link copiado: ${url}`);
    } catch {
      window.prompt('Copia el enlace de vales manuales:', url);
    }
  };

  const armarLinkVale = (vale: any) =>
    `${window.location.origin}${window.location.pathname}?vale=${encodeURIComponent(String(vale?.numero_vale ?? ''))}`;

const enviarWhatsApp = (vale: any) => {
const folio = vale?.numero_vale ?? 'S/F';
const link = armarLinkVale(vale);
const mats = (vale?.materiales || [])
  .map((m: any) => {
    const cant = m?.cantidad ?? '';
    const und = m?.unidad ?? '';
    const cod = m?.codigo ? `${m.codigo} - ` : '';
    const desc = m?.descripcion ?? '';
    return `• ${cant} ${und}: ${cod}${desc}`.trim();
  })
  .filter(Boolean)
  .join('\n');

const textoPlano = [
  `Vale Manual #${folio}`,
  `Solicitante: ${vale?.nombre_empleado ?? '—'} (${vale?.numero_empleado ?? '—'})`,
  `Area/Linea: ${vale?.area ?? '—'} / ${vale?.linea ?? '—'}`,
  `Materiales pedidos:`,
  mats || '• Sin detalle de materiales',
  `Enlace: ${link}`,
].join('\n');

window.open(`https://wa.me/?text=${encodeURIComponent(textoPlano)}`, '_blank', 'noopener,noreferrer');
};

  const imprimirComprobante = (vale: any) => {
    const link = armarLinkVale(vale);
    const win = window.open('', '_blank', 'width=760,height=960');
    if (!win) {
      window.print();
      return;
    }
    const filas = (vale?.materiales || [])
      .map(
        (m: any) =>
          `<tr><td>${m.cantidad}</td><td>${m.unidad}</td><td><strong>${m.codigo}</strong></td><td>${m.descripcion}</td><td>${m.justificacion || ''}</td></tr>`
      )
      .join('');
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"/><title>Vale #${vale?.numero_vale ?? ''}</title><style>@page{size:portrait;margin:12mm;}body{font-family:Arial,sans-serif;font-size:12px;color:#0f172a;}h1{font-size:18px;margin:0 0 6px;}table{width:100%;border-collapse:collapse;margin:12px 0;}th,td{border:1px solid #cbd5e1;padding:7px;text-align:left;}th{background:#f1f5f9;}.box{background:#f8fafc;border:1px solid #cbd5e1;padding:10px;border-radius:6px;}.firmas{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:48px;text-align:center;font-size:11px;}.linea{border-top:1px solid #475569;padding-top:5px;}</style></head><body><h1>Vale Manual #${vale?.numero_vale ?? ''}</h1><div class="box"><div><strong>Folio:</strong> #${vale?.numero_vale ?? ''}</div><div><strong>Enlace:</strong> ${link}</div><div><strong>Solicitante:</strong> ${vale?.nombre_empleado ?? ''} (${vale?.numero_empleado ?? ''})</div><div><strong>Area / Linea / Org:</strong> ${vale?.area ?? ''} · ${vale?.linea ?? ''} · ${vale?.organizacion ?? ''}</div></div><table><thead><tr><th>Cant.</th><th>Und</th><th>Codigo</th><th>Descripcion</th><th>Justificacion</th></tr></thead><tbody>${filas}</tbody></table><div><strong>Comentarios:</strong> ${vale?.comentarios || 'Sin comentarios'}</div><div class="firmas"><div class="linea">Firma Solicitante</div><div class="linea">Responsable de Surtido</div></div><script>window.onload=function(){window.print();};</script></body></html>`);
    win.document.close();
  };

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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void copiarLinkValesManuales()}
            className="px-3.5 py-2 bg-blue-50 border border-blue-200 rounded-lg text-xs font-semibold text-blue-700 hover:bg-blue-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            Link vales manuales
          </button>

          <button
            type="button"
            onClick={() => void recargarVales()}
            className="px-3.5 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Actualizar
          </button>
        </div>
      </div>

      <FormularioValeManual
        empleadosMap={empleadosMap}
        catalogos={catalogos}
        onAgregarCatalogo={agregarOpcionCatalogo}
        onRegistrarEmpleado={registrarEmpleado}
        onCrearVale={crearVale}
      />

      {ultimoValeCreado && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-emerald-950">
            <span className="font-bold">Vale #{ultimoValeCreado.numero_vale} guardado</span> en este dispositivo ({ultimoValeCreado.nombre_empleado}).
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => imprimirComprobante(ultimoValeCreado)}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              Imprimir / PDF
            </button>
            <button
              type="button"
              onClick={() => enviarWhatsApp(ultimoValeCreado)}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              Enviar por WhatsApp
            </button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 md:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-800">Mis vales ({misVales.length})</h2>
            <p className="text-xs text-slate-500">Guardados en este dispositivo hasta limpiar caché</p>
          </div>
        </div>

        {misVales.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">Aún no has creado vales en este equipo.</p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {misVales.map((v: any, idx: number) => (
              <div key={`${v?.numero_vale ?? 'vale'}-${idx}`} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-blue-700">#{v?.numero_vale}</span>{' '}
                  <span className="font-semibold text-slate-800">{v?.nombre_empleado}</span>{' '}
                  <span className="text-slate-500">· {v?.area} / {v?.linea} ({v?.organizacion})</span>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {(v?.materiales || []).map((m: any) => `${m.cantidad} ${m.unidad} ${m.codigo}`).join(' · ')}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => imprimirComprobante(v)}
                    className="px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold cursor-pointer"
                  >
                    Imprimir / PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => enviarWhatsApp(v)}
                    className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold cursor-pointer"
                  >
                    WhatsApp
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {!soloPublico && (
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
      )}
    </div>
  );
}