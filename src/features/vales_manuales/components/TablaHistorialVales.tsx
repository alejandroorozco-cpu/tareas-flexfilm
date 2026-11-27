import { useState, useMemo, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import DOMPurify from 'dompurify';
import { toast } from 'sonner';
import {
  Download,
  Search,
  History,
  Pencil,
  CheckCircle2,
  RotateCcw,
  FileSpreadsheet,
  X,
  ArrowUpDown,
  ArrowDownToLine,
  Printer,
} from 'lucide-react';
import type { ValeManualRegistro, EstadoVale } from '../types';

interface Props {
  vales: ValeManualRegistro[];
  cargando: boolean;
  busqueda: string;
  setBusqueda: (v: string) => void;
  filtroEstado: EstadoVale | '';
  setFiltroEstado: (v: EstadoVale | '') => void;
  fechaDesde?: string;
  setFechaDesde?: (v: string) => void;
  fechaHasta?: string;
  setFechaHasta?: (v: string) => void;
  ordenAscendente?: boolean;
  setOrdenAscendente?: (v: boolean | ((prev: boolean) => boolean)) => void;
  onCambiarEstado: (id: number, estado: EstadoVale) => Promise<void> | void;
  onActualizarComentario: (id: number, comentarios: string) => Promise<void> | void;
}

const POR_PAGINA = 25;

export function TablaHistorialVales({
  vales,
  cargando,
  busqueda,
  setBusqueda,
  filtroEstado,
  setFiltroEstado,
  fechaDesde = '',
  setFechaDesde,
  fechaHasta = '',
  setFechaHasta,
  ordenAscendente = false,
  setOrdenAscendente,
  onCambiarEstado,
  onActualizarComentario,
}: Props) {
  const [pagina, setPagina] = useState(1);
  const [modalHistorial, setModalHistorial] = useState<ValeManualRegistro | null>(null);
  const [valeImprimir, setValeImprimir] = useState<ValeManualRegistro | null>(null);
  const [responsableSurtido, setResponsableSurtido] = useState('');
  const [guardandoSurtido, setGuardandoSurtido] = useState(false);

  const construirEnlaceVale = (vale: ValeManualRegistro) => {
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    return `${baseUrl}?vale=${encodeURIComponent(String(vale.numero_vale))}`;
  };

const abrirWhatsAppVale = (vale: ValeManualRegistro) => {
const folio = vale.numero_vale ?? 'S/F';
const link = construirEnlaceVale(vale);
const resumenMat = (vale.materiales || [])
  .map((m) => {
    const cod = m.codigo ? `${m.codigo} - ` : '';
    return `• ${m.cantidad} ${m.unidad}: ${cod}${m.descripcion}`.trim();
  })
  .filter(Boolean)
  .join('\n');

const textoPlano = [
  `Vale Manual #${folio}`,
  `Solicitante: ${vale.nombre_empleado} (${vale.numero_empleado})`,
  `Area/Linea: ${vale.area} / ${vale.linea}`,
  `Materiales pedidos:`,
  resumenMat || '• Sin detalle de materiales',
  `Enlace: ${link}`,
].join('\n');

window.open(`https://wa.me/?text=${encodeURIComponent(textoPlano)}`, '_blank', 'noopener,noreferrer');
};

  const registrarResponsableSurtido = async (vale: ValeManualRegistro) => {
    const limpio = responsableSurtido.trim().toUpperCase();
    if (!limpio) return;
    setGuardandoSurtido(true);
    try {
      const notaPrevia = (vale.comentarios || '').trim();
      const marcaSurtido = `SURTIDO POR: ${limpio}`;
      const nuevoComentario = notaPrevia.includes(marcaSurtido)
        ? notaPrevia
        : [notaPrevia, marcaSurtido].filter(Boolean).join(' · ');
      await onActualizarComentario(vale.id, nuevoComentario);
      setValeImprimir({ ...vale, comentarios: nuevoComentario });
    } finally {
      setGuardandoSurtido(false);
    }
  };
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [textoComentario, setTextoComentario] = useState('');
  const [guardandoId, setGuardandoId] = useState<number | null>(null);

  const prevLengthRef = useRef(vales.length);
  const finTablaRef = useRef<HTMLDivElement | null>(null);
  const totalPaginas = Math.max(1, Math.ceil(vales.length / POR_PAGINA));

  useEffect(() => {
    if (vales.length > prevLengthRef.current) {
      const destino = ordenAscendente ? totalPaginas : 1;
      setPagina(destino);
      // sin scroll forzado hacia abajo
    } else if (pagina > totalPaginas) {
      setPagina(totalPaginas);
    }
    prevLengthRef.current = vales.length;
  }, [vales.length, totalPaginas, pagina, ordenAscendente]);

  const filasPagina = useMemo(() => {
    const inicio = (pagina - 1) * POR_PAGINA;
    return vales.slice(inicio, inicio + POR_PAGINA);
  }, [vales, pagina]);

  const exportarExcel = () => {
    const filas = vales.map((v, idx) => ({
      Consecutivo: idx + 1,
      Vale: v.numero_vale,
      No_Empleado: v.numero_empleado,
      Solicitante: v.nombre_empleado,
      Linea: v.linea,
      Area: v.area,
      Organizacion: v.organizacion,
      Estado: v.estado,
      Materiales: (v.materiales || [])
        .map((m) => `${m.cantidad} ${m.unidad} - ${m.codigo} - ${m.descripcion}`)
        .join(' | '),
      Creado_Por: v.creado_por || '',
      Cerrado_Por: v.cerrado_por || '',
      Comentarios: v.comentarios || '',
      Fecha_Creacion: v.creado_en || '',
    }));

    const ws = XLSX.utils.json_to_sheet(filas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Vales Manuales');
    XLSX.writeFile(wb, `vales_manuales_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const abrirEdicionComentario = (vale: ValeManualRegistro) => {
    setEditandoId(vale.id);
    setTextoComentario(vale.comentarios || '');
  };

  const guardarComentario = async (id: number) => {
    setGuardandoId(id);
    try {
      await onActualizarComentario(id, textoComentario);
      setEditandoId(null);
    } finally {
      setGuardandoId(null);
    }
  };

  const imprimirValePdf = (vale: ValeManualRegistro) => {
    setValeImprimir(vale);
    setResponsableSurtido('');
    const linkVale = construirEnlaceVale(vale);
    const ventana = window.open('', '_blank', 'width=760,height=960');
    if (!ventana) {
      window.setTimeout(() => window.print(), 200);
      return;
    }

    const filasMat = (vale.materiales || [])
      .map(
        (m) => `
          <tr>
            <td>${m.cantidad}</td>
            <td>${m.unidad}</td>
            <td><strong>${m.codigo}</strong></td>
            <td>${m.descripcion}</td>
            <td>${m.justificacion}</td>
          </tr>`
      )
      .join('');

    ventana.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Vale Manual #${vale.numero_vale}</title>
  <style>
    @page { size: portrait; margin: 12mm; }
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; font-size: 12px; }
    h1 { font-size: 18px; margin: 0 0 6px 0; }
    .folio-box { background: #eff6ff; border: 1px solid #93c5fd; padding: 10px 12px; border-radius: 6px; margin-bottom: 14px; font-size: 11px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 16px; background: #f8fafc; border: 1px solid #cbd5e1; padding: 12px; border-radius: 6px; margin-bottom: 14px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    .firmas { display: grid; grid-template-columns: 1fr 1fr; gap: 48px; margin-top: 56px; text-align: center; font-size: 11px; }
    .linea-firma { border-top: 1px solid #475569; padding-top: 6px; }
  </style>
</head>
<body>
  <h1>Comprobante de Vale Manual #${vale.numero_vale}</h1>
  <div class="folio-box">
    <div><strong>Folio de activacion:</strong> #${vale.numero_vale}</div>
    <div><strong>Enlace del vale:</strong> ${linkVale}</div>
  </div>
  <div class="grid">
    <div><strong>Solicitante:</strong> ${vale.nombre_empleado} (ID: ${vale.numero_empleado})</div>
    <div><strong>Estado:</strong> ${vale.estado}</div>
    <div><strong>Area / Linea:</strong> ${vale.area} · ${vale.linea}</div>
    <div><strong>Organizacion:</strong> ${vale.organizacion}</div>
    <div><strong>Creado por:</strong> ${vale.creado_por || '—'}</div>
    <div><strong>Cerrado por:</strong> ${vale.cerrado_por || 'Pendiente'}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Cant.</th>
        <th>Und</th>
        <th>Codigo</th>
        <th>Descripcion</th>
        <th>Justificacion</th>
      </tr>
    </thead>
    <tbody>${filasMat}</tbody>
  </table>
  <div><strong>Comentarios y surtido:</strong> ${vale.comentarios || 'Sin comentarios'}</div>
  <div class="firmas">
    <div class="linea-firma">Firma Solicitante / Operacion</div>
    <div class="linea-firma">Responsable de Surtido / Almacen</div>
  </div>
  <script>
    window.onload = function() {
      window.print();
    };
  </script>
</body>
</html>`);
    ventana.document.close();
  };

  const ejecutarCambioEstado = async (vale: ValeManualRegistro, siguiente: EstadoVale) => {
    setGuardandoId(vale.id);
    try {
      await onCambiarEstado(vale.id, siguiente);
    } finally {
      setGuardandoId(null);
    }
  };

  const alternarEstado = (vale: ValeManualRegistro) => {
    const siguiente: EstadoVale = vale.estado === 'Abierto' ? 'Cerrado' : 'Abierto';
    const accionTexto = siguiente === 'Cerrado' ? 'cerrar' : 'reabrir';
    toast(`¿Confirmas ${accionTexto} el vale #${vale.numero_vale}?`, {
      action: {
        label: siguiente === 'Cerrado' ? 'Cerrar' : 'Reabrir',
        onClick: () => void ejecutarCambioEstado(vale, siguiente),
      },
    });
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800">
            Historial de Vales Manuales ({vales.length})
          </h2>
          <p className="text-xs text-slate-500">
            Sin borrados · Trazabilidad por usuario de login, cierre y bitácora de auditoría
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportarExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Excel
          </button>

          {setOrdenAscendente && (
            <button
              type="button"
              onClick={() => setOrdenAscendente((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium transition cursor-pointer"
              title="Cambiar orden de folios"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              {ordenAscendente ? 'Ascendente (nuevos abajo)' : 'Descendente'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setPagina(totalPaginas)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition cursor-pointer"
            title="Ir a la página más reciente"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            Ir al final
          </button>

          <select
            value={filtroEstado}
            onChange={(e) => {
              setFiltroEstado(e.target.value as EstadoVale | '');
              setPagina(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 bg-white"
          >
            <option value="">Todos los estatus</option>
            <option value="Abierto">Abierto</option>
            <option value="Cerrado">Cerrado</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                setPagina(1);
              }}
              placeholder="Buscar vale, empleado, línea, área, org..."
              className="pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-700 w-64"
            />
          </div>
        </div>
      </div>

      {(setFechaDesde || setFechaHasta) && (
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 text-xs text-slate-600">
          <span className="font-medium">Filtrar por fecha:</span>
          {setFechaDesde && (
            <input
              type="date"
              value={fechaDesde}
              onChange={(e) => {
                setFechaDesde(e.target.value);
                setPagina(1);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-700"
            />
          )}
          <span>a</span>
          {setFechaHasta && (
            <input
              type="date"
              value={fechaHasta}
              onChange={(e) => {
                setFechaHasta(e.target.value);
                setPagina(1);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-700"
            />
          )}
          {(fechaDesde || fechaHasta) && (
            <button
              type="button"
              onClick={() => {
                setFechaDesde?.('');
                setFechaHasta?.('');
                setPagina(1);
              }}
              className="px-2 py-1 rounded text-blue-600 hover:bg-blue-50 font-medium cursor-pointer"
            >
              Limpiar fechas
            </button>
          )}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500 font-semibold">
              <th className="py-3 px-2 w-12">#</th>
              <th className="py-3 px-3">Vale</th>
              <th className="py-3 px-3">Solicitante</th>
              <th className="py-3 px-3">Área / Línea / Org</th>
              <th className="py-3 px-3">Materiales</th>
              <th className="py-3 px-3">Estado</th>
              <th className="py-3 px-3">Cierre / Responsable</th>
              <th className="py-3 px-3">Comentarios y Bitácora</th>
              <th className="py-3 px-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {cargando ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-slate-400">
                  Cargando vales manuales...
                </td>
              </tr>
            ) : filasPagina.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-slate-400">
                  No se encontraron vales con los filtros actuales.
                </td>
              </tr>
            ) : (
              filasPagina.map((vale, idx) => {
                const consecutivo = (pagina - 1) * POR_PAGINA + idx + 1;
                const estaOcupado = guardandoId === vale.id;

                return (
                  <tr key={vale.id} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3 px-2 font-semibold text-slate-400">{consecutivo}</td>
                    <td className="py-3 px-3 font-bold text-blue-600 whitespace-nowrap">
                      #{vale.numero_vale}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-800">{vale.nombre_empleado}</div>
                      <div className="text-slate-500">ID: {vale.numero_empleado}</div>
                      {vale.creado_por && (
                        <div className="text-[11px] text-slate-400">Alta: {vale.creado_por}</div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-700">
                        {vale.area} · {vale.linea}
                      </div>
                      <div className="text-[11px] text-slate-400">{vale.organizacion}</div>
                    </td>
                    <td className="py-3 px-3 max-w-xs">
                      {(vale.materiales || []).map((m, mIdx) => (
                        <div key={mIdx} className="text-slate-700 mb-1 last:mb-0">
                          <span className="font-semibold">
                            {m.cantidad} {m.unidad}
                          </span>{' '}
                          - {m.codigo} - {m.descripcion}
                        </div>
                      ))}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          vale.estado === 'Cerrado'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {vale.estado}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      {vale.estado === 'Cerrado' ? (
                        <>
                          <div className="font-medium text-slate-700">
                            {vale.cerrado_por || 'Sistema'}
                          </div>
                          {vale.fecha_cierre && (
                            <div className="text-[11px] text-slate-400">
                              {new Date(vale.fecha_cierre).toLocaleString('es-MX')}
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-400">Pendiente de cierre</span>
                      )}
                    </td>
                    <td className="py-3 px-3 max-w-xs">
                      {editandoId === vale.id ? (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            value={textoComentario}
                            onChange={(e) => setTextoComentario(e.target.value)}
                            className="w-full px-2 py-1 rounded border border-slate-300 text-xs"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={estaOcupado}
                              onClick={() => guardarComentario(vale.id)}
                              className="px-2 py-1 rounded bg-blue-600 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Guardar
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditandoId(null)}
                              className="px-2 py-1 rounded border border-slate-200 text-[11px] cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-600">{vale.comentarios || '—'}</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => imprimirValePdf(vale)}
                          className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 cursor-pointer"
                          title="Imprimir / Guardar PDF del vale"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setModalHistorial(vale)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                          title="Ver historial de auditoría"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => abrirEdicionComentario(vale)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                          title="Editar comentario"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={vale.estado === 'Cerrado'}
                          disabled={estaOcupado}
                          onClick={() => alternarEstado(vale)}
                          className="inline-flex items-center gap-2 px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          title={vale.estado === 'Abierto' ? 'Cambiar a Cerrado' : 'Cambiar a Abierto'}
                        >
                          <span
                            className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                              vale.estado === 'Cerrado' ? 'bg-emerald-600' : 'bg-amber-500'
                            }`}
                          >
                            <span
                              className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                                vale.estado === 'Cerrado' ? 'translate-x-3.5' : 'translate-x-0.5'
                              }`}
                            />
                          </span>
                          <span className="text-[11px] font-semibold text-slate-700">
                            {vale.estado === 'Abierto' ? 'Abierto' : 'Cerrado'}
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
        <div className="inline-flex items-center gap-1.5">
          <FileSpreadsheet className="w-3.5 h-3.5 text-slate-400" />
          <span>
            Página {pagina} de {totalPaginas} · Mostrando {filasPagina.length} de {vales.length} registros
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={pagina <= 1}
            onClick={() => setPagina(1)}
            className="px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
          >
            Inicio
          </button>
          <button
            type="button"
            disabled={pagina <= 1}
            onClick={() => setPagina((p) => Math.max(1, p - 1))}
            className="px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
          >
            Anterior
          </button>
          <button
            type="button"
            disabled={pagina >= totalPaginas}
            onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
            className="px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
          >
            Siguiente
          </button>
          <button
            type="button"
            disabled={pagina >= totalPaginas}
            onClick={() => setPagina(totalPaginas)}
            className="px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
          >
            Final
          </button>
        </div>
        <div ref={finTablaRef} />
      </div>

      {valeImprimir && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
          <div className="bg-white rounded-xl max-w-2xl w-full p-6 shadow-xl space-y-4 print:shadow-none print:max-w-none print:rounded-none">
            <style>{`@page { size: portrait; margin: 12mm; } @media print { body * { visibility: hidden; } .comprobante-vale-print, .comprobante-vale-print * { visibility: visible; } .comprobante-vale-print { position: absolute; left: 0; top: 0; width: 100%; } .no-print { display: none !important; } }`}</style>
            <div className="comprobante-vale-print space-y-4 text-xs text-slate-800">
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Comprobante de Vale Manual #{valeImprimir.numero_vale}
                  </h3>
                  <p className="text-[11px] text-slate-600 break-all">
                    Enlace: {construirEnlaceVale(valeImprimir)}
                  </p>
                </div>
                <div className="flex items-center gap-2 no-print">
                  <button
                    type="button"
                    onClick={() => abrirWhatsAppVale(valeImprimir)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 cursor-pointer"
                  >
                    Enviar por WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 cursor-pointer"
                  >
                    Imprimir / PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setValeImprimir(null)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-4 h-4 text-slate-500" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div><span className="font-semibold">Solicitante:</span> {valeImprimir.nombre_empleado} (ID: {valeImprimir.numero_empleado})</div>
                <div><span className="font-semibold">Estado:</span> {valeImprimir.estado}</div>
                <div><span className="font-semibold">Área / Línea:</span> {valeImprimir.area} · {valeImprimir.linea}</div>
                <div><span className="font-semibold">Organización:</span> {valeImprimir.organizacion}</div>
                <div><span className="font-semibold">Creado por:</span> {valeImprimir.creado_por || '—'}</div>
                <div><span className="font-semibold">Cerrado por:</span> {valeImprimir.cerrado_por || 'Pendiente'}</div>
              </div>

              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="py-2 px-2.5">Cant.</th>
                      <th className="py-2 px-2.5">Und</th>
                      <th className="py-2 px-2.5">Código</th>
                      <th className="py-2 px-2.5">Descripción</th>
                      <th className="py-2 px-2.5">Justificación</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(valeImprimir.materiales || []).map((m, i) => (
                      <tr key={m.id || i}>
                        <td className="py-2 px-2.5 font-semibold">{m.cantidad}</td>
                        <td className="py-2 px-2.5">{m.unidad}</td>
                        <td className="py-2 px-2.5 font-semibold">{m.codigo}</td>
                        <td className="py-2 px-2.5">{m.descripcion}</td>
                        <td className="py-2 px-2.5">{m.justificacion}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <span className="font-semibold">Comentarios:</span> {valeImprimir.comentarios || 'Sin comentarios'}
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2 no-print">
                <div className="font-semibold text-slate-700">
                  Asignar responsable de surtido (trazabilidad por folio #{valeImprimir.numero_vale})
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={responsableSurtido}
                    onChange={(e) => setResponsableSurtido(e.target.value)}
                    placeholder="Nombre o ID de quien surtio"
                    className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white uppercase"
                  />
                  <button
                    type="button"
                    disabled={guardandoSurtido || !responsableSurtido.trim()}
                    onClick={() => void registrarResponsableSurtido(valeImprimir)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-semibold hover:bg-slate-900 disabled:opacity-40 cursor-pointer"
                  >
                    {guardandoSurtido ? 'Guardando...' : 'Registrar surtido'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-8 pt-8 text-center text-[11px] text-slate-600">
                <div className="border-t border-slate-400 pt-1">Firma Solicitante / Operación</div>
                <div className="border-t border-slate-400 pt-1">Firma Almacén / Revisión</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {modalHistorial && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="font-bold text-slate-800 text-sm">
                Historial de Vale #{modalHistorial.numero_vale}
              </h3>
              <button
                type="button"
                onClick={() => setModalHistorial(null)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
              {(modalHistorial.historial || []).length === 0 ? (
                <p className="text-slate-400">Sin eventos registrados.</p>
              ) : (
                (modalHistorial.historial || []).map((ev, idx) => (
                  <div key={ev.id || idx} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                    <div className="flex items-center justify-between font-semibold text-slate-700">
                      <span>{ev.accion}</span>
                      <span className="text-[11px] text-slate-400">
                        {ev.fecha ? new Date(ev.fecha).toLocaleString('es-MX') : ''}
                      </span>
                    </div>
                    <div className="text-slate-600 mt-0.5">{ev.detalle}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">Usuario: {ev.usuario}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}