import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Printer,
  RefreshCw,
  Trash2,
  UserCheck,
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { useUsuarios } from "@/hooks/useUsuarios";
import { apiGin } from "../utils/ginApi";
import { imprimirEtiquetaProvisionalGIN } from "../utils/ginPdf";
import {
  cerrarPendienteGinPorPen,
  editarPendienteGinPorPen,
  eliminarPendienteGinPorPen,
  listarPendientesGinAgrupados,
  obtenerMotivosGinSupabase,
  reasignarPendienteGinPorPen,
  type GinMotivoConfig,
  type GinPendienteAgrupado,
} from "../services/ginService";

export function MisPendientesGin() {
  const { usuario } = useAuthStore();
  const { usuarios } = useUsuarios();
  const esComprador = usuario?.rol === "comprador";
  const esAdminOSup = usuario?.rol === "admin" || usuario?.rol === "supervisor";

  const [pendientes, setPendientes] = useState<GinPendienteAgrupado[]>([]);
  const [motivosList, setMotivosList] = useState<GinMotivoConfig[]>([]);
  const [cargando, setCargando] = useState(true);
  const [filtroEstatus, setFiltroEstatus] = useState<"Pendiente" | "Cerrado" | "todos">("Pendiente");
  const [busqueda, setBusqueda] = useState("");
  const [compradorSimuladoUid, setCompradorSimuladoUid] = useState("");

  // Modal Cierre
  const [seleccionadoCierre, setSeleccionadoCierre] = useState<GinPendienteAgrupado | null>(null);
  const [ginsInput, setGinsInput] = useState("");
  const [comentariosCierre, setComentariosCierre] = useState("");
  const [guardandoCierre, setGuardandoCierre] = useState(false);

  // Modal Reasignación
  const [seleccionadoReasignar, setSeleccionadoReasignar] = useState<GinPendienteAgrupado | null>(null);
  const [nuevoCompradorUid, setNuevoCompradorUid] = useState("");
  const [notaReasignacion, setNotaReasignacion] = useState("");
  const [guardandoReasignar, setGuardandoReasignar] = useState(false);
  const [reenviandoPen, setReenviandoPen] = useState<string | null>(null);

  // Modal Edición (CRUD Update)
  const [seleccionadoEditar, setSeleccionadoEditar] = useState<GinPendienteAgrupado | null>(null);
  const [editForm, setEditForm] = useState({
    po: "",
    proveedor: "",
    factura: "",
    fecha_factura: "",
    motivo: "",
    comentarios_almacen: "",
  });
  const [guardandoEditar, setGuardandoEditar] = useState(false);

  const listaCompradores = useMemo(
    () =>
      Object.values(usuarios)
        .filter((u) => u.rol === "comprador" || u.rol === "admin")
        .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [usuarios]
  );

  const compradorSimulado = useMemo(
    () => listaCompradores.find((c) => c.uid === compradorSimuladoUid) || null,
    [listaCompradores, compradorSimuladoUid]
  );

  const cargar = async () => {
    if (!usuario) return;
    setCargando(true);
    try {
      const filtro = esComprador
        ? { compradorUid: usuario.uid, compradorNombre: usuario.nombre }
        : compradorSimulado
        ? { compradorUid: compradorSimulado.uid, compradorNombre: compradorSimulado.nombre }
        : undefined;
      const lista = await listarPendientesGinAgrupados(filtro);
      setPendientes(lista);
    } catch (e) {
      toast.error("Error cargando pendientes: " + (e as Error).message);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargar();
  }, [usuario?.uid, usuario?.rol, compradorSimulado?.uid]);

  useEffect(() => {
    if (esAdminOSup) {
      obtenerMotivosGinSupabase()
        .then(setMotivosList)
        .catch(() => {});
    }
  }, [esAdminOSup]);

  const filtrados = pendientes.filter((p) => {
    if (filtroEstatus !== "todos" && p.estatus !== filtroEstatus) return false;
    if (!busqueda.trim()) return true;
    const q = busqueda.toLowerCase();
    return (
      p.pen.toLowerCase().includes(q) ||
      p.factura.toLowerCase().includes(q) ||
      p.proveedor.toLowerCase().includes(q) ||
      p.po.toLowerCase().includes(q) ||
      p.comprador_nombre.toLowerCase().includes(q)
    );
  });

  const handleCerrar = async () => {
    if (!seleccionadoCierre) return;
    if (!ginsInput.trim()) {
      toast.error("Ingresa el número de GINS para cerrar el pendiente");
      return;
    }
    setGuardandoCierre(true);
    try {
      await cerrarPendienteGinPorPen(seleccionadoCierre.pen, {
        gins: ginsInput.trim().toUpperCase(),
        comentarios_comprador: comentariosCierre.trim(),
      });
      toast.success(`Pendiente ${seleccionadoCierre.pen} cerrado correctamente`);
      setSeleccionadoCierre(null);
      setGinsInput("");
      setComentariosCierre("");
      await cargar();
    } catch (e) {
      toast.error("Error al cerrar: " + (e as Error).message);
    } finally {
      setGuardandoCierre(false);
    }
  };

  const handleReasignar = async () => {
    if (!seleccionadoReasignar) return;
    const destino = listaCompradores.find((c) => c.uid === nuevoCompradorUid);
    if (!destino) {
      toast.error("Selecciona el comprador destino");
      return;
    }
    setGuardandoReasignar(true);
    try {
      await reasignarPendienteGinPorPen(seleccionadoReasignar.pen, {
        nuevoCompradorUid: destino.uid,
        nuevoCompradorNombre: destino.nombre,
        nuevoCompradorEmail: destino.email || "",
        notaReasignacion: notaReasignacion.trim(),
        reabrir: true,
      });

      // Notificar por correo al nuevo comprador
      const correoNuevo = destino.email?.trim() || "";
      if (!correoNuevo) {
        toast.warning(
          `${seleccionadoReasignar.pen} reasignado a ${destino.nombre}, pero no tiene correo registrado.`
        );
      } else {
        try {
          await apiGin("sendGINNotificationEmail", {
            folio: seleccionadoReasignar.pen,
            poNumber: seleccionadoReasignar.po,
            vendorName: seleccionadoReasignar.proveedor,
            invoice: seleccionadoReasignar.factura,
            invoiceReceivedDate: seleccionadoReasignar.fecha_factura || "",
            reason: seleccionadoReasignar.motivo,
            buyerName: destino.nombre,
            buyerEmail: correoNuevo,
            reportedBy: usuario?.nombre || "Sistema",
            comentarios: `Reasignado por ${usuario?.nombre || "usuario"}. ${notaReasignacion.trim()}`,
            items: seleccionadoReasignar.partidas.map((pt) => ({
              ITEM_CODE: pt.codigo,
              DESCRIPTION: pt.descripcion_material,
              QUANTITY: String(pt.cantidad),
              UBICACION: pt.ubicacion,
              COMENTARIOS: pt.comentarios_especificos,
            })),
            facturaUrls: seleccionadoReasignar.foto_factura_urls,
            materialUrls: seleccionadoReasignar.imagen_material_urls,
          });
          toast.success(`Solicitud de correo de reasignación enviada a ${correoNuevo} (verifica bandeja/logs)`);
        } catch (mailErr) {
          const msg = (mailErr as Error).message || "Error desconocido al enviar correo";
          console.error("Error enviando correo de reasignación GIN:", mailErr);
          toast.error(`Reasignado, pero falló el envío de correo: ${msg}`);
        }
      }

      toast.success(`${seleccionadoReasignar.pen} reasignado a ${destino.nombre}`);
      setSeleccionadoReasignar(null);
      setNuevoCompradorUid("");
      setNotaReasignacion("");
      await cargar();
    } catch (e) {
      toast.error("Error al reasignar: " + (e as Error).message);
    } finally {
      setGuardandoReasignar(false);
    }
  };

  const abrirEditar = (p: GinPendienteAgrupado) => {
    setSeleccionadoEditar(p);
    setEditForm({
      po: p.po,
      proveedor: p.proveedor,
      factura: p.factura,
      fecha_factura: p.fecha_factura || "",
      motivo: p.motivo,
      comentarios_almacen: p.comentarios_almacen,
    });
  };

  const handleGuardarEdicion = async () => {
    if (!seleccionadoEditar) return;
    if (!editForm.factura.trim()) {
      toast.error("La factura es obligatoria");
      return;
    }
    setGuardandoEditar(true);
    try {
      await editarPendienteGinPorPen(seleccionadoEditar.pen, {
        po: editForm.po.trim(),
        proveedor: editForm.proveedor.trim(),
        factura: editForm.factura.trim(),
        fecha_factura: editForm.fecha_factura,
        motivo: editForm.motivo,
        comentarios_almacen: editForm.comentarios_almacen.trim(),
      });
      toast.success(`${seleccionadoEditar.pen} actualizado`);
      setSeleccionadoEditar(null);
      await cargar();
    } catch (e) {
      toast.error("Error al actualizar: " + (e as Error).message);
    } finally {
      setGuardandoEditar(false);
    }
  };

  const handleReimprimirEtiqueta = (p: GinPendienteAgrupado) => {
    try {
      const fechaEtiqueta = p.fecha_factura || (p.fecha_inicio ? p.fecha_inicio.slice(0, 10) : "");
      imprimirEtiquetaProvisionalGIN({
        id: p.pen,
        po: p.po,
        proveedor: p.proveedor,
        factura: p.factura,
        fecha: fechaEtiqueta,
        motivo: p.motivo,
        comprador: p.comprador_nombre,
        items: p.partidas.map((pt) => ({
          ITEM_CODE: pt.codigo,
          DESCRIPTION: pt.descripcion_material,
          QUANTITY: pt.cantidad,
        })),
      });
    } catch (e) {
      toast.error("Error generando etiqueta: " + (e as Error).message);
    }
  };

  const handleReenviarCorreo = async (p: GinPendienteAgrupado) => {
    const compradorCatalogo = p.comprador_uid
      ? listaCompradores.find((c) => c.uid === p.comprador_uid)
      : listaCompradores.find(
          (c) => c.nombre.trim().toLowerCase() === p.comprador_nombre.trim().toLowerCase()
        );
    const correoDestino = (compradorCatalogo?.email || p.comprador_email || "").trim();

    if (!correoDestino) {
      toast.warning(
        `El comprador ${p.comprador_nombre} no tiene correo registrado para ${p.pen}.`
      );
      return;
    }

    setReenviandoPen(p.pen);
    try {
      await apiGin("sendGINNotificationEmail", {
        folio: p.pen,
        poNumber: p.po,
        vendorName: p.proveedor,
        invoice: p.factura,
        invoiceReceivedDate: p.fecha_factura || "",
        reason: p.motivo,
        buyerName: p.comprador_nombre,
        buyerEmail: correoDestino,
        reportedBy: usuario?.nombre || "Sistema",
        comentarios: `Reenvío manual por ${usuario?.nombre || "usuario"}. ${p.comentarios_almacen || ""}`.trim(),
        items: p.partidas.map((pt) => ({
          ITEM_CODE: pt.codigo,
          DESCRIPTION: pt.descripcion_material,
          QUANTITY: String(pt.cantidad),
          UBICACION: pt.ubicacion,
          COMENTARIOS: pt.comentarios_especificos,
        })),
        facturaUrls: p.foto_factura_urls,
        materialUrls: p.imagen_material_urls,
      });
      toast.success(`Solicitud de reenvío enviada a ${correoDestino} (${p.pen}); verifica recepción o logs`);
    } catch (mailErr) {
      const msg = (mailErr as Error).message || "Error desconocido al reenviar correo";
      console.error("Error reenviando correo GIN:", mailErr);
      toast.error(`No se pudo reenviar el correo de ${p.pen}: ${msg}`);
    } finally {
      setReenviandoPen(null);
    }
  };

  const handleEliminar = async (pen: string) => {
    if (!window.confirm(`¿Eliminar definitivamente el registro ${pen} y todas sus partidas?`)) return;
    try {
      await eliminarPendienteGinPorPen(pen);
      toast.success(`Registro ${pen} eliminado`);
      await cargar();
    } catch (e) {
      toast.error("Error al eliminar: " + (e as Error).message);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800">
            {esComprador ? "Mis Pendientes GIN" : "Bandeja General de Pendientes GIN"}
          </h2>
          {esComprador && (
            <p className="text-xs text-slate-500">
              Pendientes asignados a {usuario?.nombre}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!esComprador && (
            <select
              value={compradorSimuladoUid}
              onChange={(e) => setCompradorSimuladoUid(e.target.value)}
              className="border border-violet-300 bg-violet-50 text-violet-900 font-semibold rounded-lg px-2.5 py-1.5 text-xs outline-none"
              title="Simular exactamente lo que ve este comprador"
            >
              <option value="">👁️ Vista: Todos los compradores</option>
              {listaCompradores.map((comp) => (
                <option key={comp.uid} value={comp.uid}>
                  👤 Vista de: {comp.nombre}
                </option>
              ))}
            </select>
          )}

          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar PEN, PO, Factura, Proveedor…"
            className="border border-slate-300 bg-white rounded-lg px-3 py-1.5 text-xs outline-none focus:border-violet-500 w-56"
          />

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
            {(["Pendiente", "Cerrado", "todos"] as const).map((est) => (
              <button
                key={est}
                onClick={() => setFiltroEstatus(est)}
                className={
                  "px-3 py-1.5 rounded-md font-semibold transition " +
                  (filtroEstatus === est
                    ? "bg-violet-600 text-white"
                    : "text-slate-600 hover:bg-slate-100")
                }
              >
                {est === "Pendiente" ? "Pendientes" : est === "Cerrado" ? "Cerrados" : "Todos"}
              </button>
            ))}
          </div>

          <button
            onClick={cargar}
            disabled={cargando}
            className="p-2 bg-white border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50"
            title="Actualizar"
          >
            <RefreshCw className={"w-4 h-4 " + (cargando ? "animate-spin" : "")} />
          </button>
        </div>
      </div>

      {cargando ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Cargando pendientes GIN…
        </div>
      ) : filtrados.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          No hay registros que coincidan con el filtro actual.
        </div>
      ) : (
        <div className="grid gap-3">
          {filtrados.map((p) => (
            <div
              key={p.pen}
              className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-sm px-2.5 py-0.5 rounded bg-violet-100 text-violet-800">
                    {p.pen}
                  </span>
                  {p.estatus === "Pendiente" ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      <Clock className="w-3.5 h-3.5" /> Pendiente
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-800">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Cerrado {p.gins ? `· GINS: ${p.gins}` : ""}
                    </span>
                  )}
                  <span className="text-xs text-slate-400">
                    Inicio: {new Date(p.fecha_inicio).toLocaleDateString("es-MX")}
                  </span>
                </div>

                {/* Botones de acción CRUD */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => handleReimprimirEtiqueta(p)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-xs font-bold"
                    title="Reimprimir etiqueta provisional GIN"
                  >
                    <Printer className="w-3.5 h-3.5" /> Etiqueta
                  </button>

                  <button
                    onClick={() => handleReenviarCorreo(p)}
                    disabled={reenviandoPen === p.pen}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-lg text-xs font-bold disabled:opacity-50"
                    title="Reenviar correo de notificación al comprador"
                  >
                    <RefreshCw className={"w-3.5 h-3.5 " + (reenviandoPen === p.pen ? "animate-spin" : "")} />
                    {reenviandoPen === p.pen ? "Enviando…" : "Reenviar correo"}
                  </button>

                  <button
                    onClick={() => {
                      setSeleccionadoReasignar(p);
                      setNuevoCompradorUid("");
                      setNotaReasignacion("");
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold"
                    title="Reasignar este pendiente a otro comprador"
                  >
                    <UserCheck className="w-3.5 h-3.5" /> Reasignar
                  </button>

                  {esAdminOSup && (
                    <>
                      <button
                        onClick={() => abrirEditar(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
                        title="Editar datos del pendiente"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Editar
                      </button>

                      <button
                        onClick={() => handleEliminar(p.pen)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold"
                        title="Eliminar registro"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}

                  {p.estatus === "Pendiente" && (
                    <button
                      onClick={() => {
                        setSeleccionadoCierre(p);
                        setGinsInput("");
                        setComentariosCierre("");
                      }}
                      className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-bold"
                    >
                      Cerrar Pendiente
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                <div>
                  <span className="text-slate-400 block">PO</span>
                  <strong className="text-slate-800">{p.po || "Sin PO"}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Proveedor</span>
                  <strong className="text-slate-800">{p.proveedor || "—"}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Factura (Fecha: {p.fecha_factura || "—"})</span>
                  <strong className="text-slate-800">{p.factura}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Motivo</span>
                  <strong className="text-rose-700">{p.motivo}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Comprador</span>
                  <span className="text-slate-700 font-medium">{p.comprador_nombre}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Elaborado por</span>
                  <span className="text-slate-700">{p.elaborado_por_nombre}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 block">Comentarios de almacén</span>
                  <span className="text-slate-700">{p.comentarios_almacen || "Ninguno"}</span>
                </div>
              </div>

              {p.comentarios_comprador && (
                <div className="bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-xs text-green-900">
                  <strong>Notas / Comentarios del comprador:</strong> {p.comentarios_comprador}
                </div>
              )}

              {p.partidas.length > 0 && (
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-100 text-slate-600">
                      <tr>
                        <th className="p-2 text-left">Código</th>
                        <th className="p-2 text-left">Descripción del material</th>
                        <th className="p-2 text-center">Cant.</th>
                        <th className="p-2 text-left">Ubicación</th>
                        <th className="p-2 text-left">Comentarios específicos</th>
                      </tr>
                    </thead>
                    <tbody>
                      {p.partidas.map((it) => (
                        <tr key={it.id} className="border-t border-slate-100">
                          <td className="p-2 font-bold text-violet-700">{it.codigo}</td>
                          <td className="p-2">{it.descripcion_material}</td>
                          <td className="p-2 text-center font-semibold">
                            {it.cantidad} {p.unidad}
                          </td>
                          <td className="p-2">{it.ubicacion || "—"}</td>
                          <td className="p-2 text-slate-500">{it.comentarios_especificos || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {(p.foto_factura_urls.length > 0 || p.imagen_material_urls.length > 0) && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {p.foto_factura_urls.map((f, i) => (
                    <a
                      key={`fac-${i}`}
                      href={f.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-green-300 bg-green-50 text-green-800 text-xs font-medium hover:bg-green-100"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {f.name || "Factura"}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ))}
                  {p.imagen_material_urls.map((m, i) => (
                    <a
                      key={`mat-${i}`}
                      href={m.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-amber-300 bg-amber-50 text-amber-800 text-xs font-medium hover:bg-amber-100"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      {m.name || "Foto material"}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal 1: Cerrar Pendiente */}
      {seleccionadoCierre && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-800">Cerrar {seleccionadoCierre.pen}</h3>
              <button onClick={() => setSeleccionadoCierre(null)} className="text-slate-400 hover:text-slate-600 font-bold">✕</button>
            </div>
            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Número de GINS *</label>
                <input
                  type="text"
                  value={ginsInput}
                  onChange={(e) => setGinsInput(e.target.value)}
                  placeholder="Ej. 414372755"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm uppercase outline-none focus:border-violet-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Comentarios del comprador</label>
                <textarea
                  rows={3}
                  value={comentariosCierre}
                  onChange={(e) => setComentariosCierre(e.target.value)}
                  placeholder="Notas de resolución…"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-violet-500 resize-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setSeleccionadoCierre(null)} className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-600">Cancelar</button>
              <button onClick={handleCerrar} disabled={guardandoCierre} className="px-4 py-2 bg-green-600 text-white rounded-lg text-xs font-bold disabled:opacity-50">
                {guardandoCierre ? "Guardando…" : "Confirmar Cierre"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Reasignar Pendiente a otro Comprador */}
      {seleccionadoReasignar && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-800">Reasignar {seleccionadoReasignar.pen}</h3>
              <button onClick={() => setSeleccionadoReasignar(null)} className="text-slate-400 hover:text-slate-600 font-bold">✕</button>
            </div>
            <p className="text-xs text-slate-500">
              Comprador actual: <strong>{seleccionadoReasignar.comprador_nombre}</strong>. Al reasignar, el pendiente pasará a estatus <strong>Pendiente</strong> en la bandeja del nuevo comprador.
            </p>
            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nuevo Comprador *</label>
                <select
                  value={nuevoCompradorUid}
                  onChange={(e) => setNuevoCompradorUid(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white outline-none focus:border-violet-500"
                >
                  <option value="">Seleccione comprador…</option>
                  {listaCompradores.map((c) => (
                    <option key={c.uid} value={c.uid}>{c.nombre}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Motivo de reasignación (opcional)</label>
                <input
                  type="text"
                  value={notaReasignacion}
                  onChange={(e) => setNotaReasignacion(e.target.value)}
                  placeholder="Ej. Esta PO corresponde a Ximena"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-violet-500"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setSeleccionadoReasignar(null)} className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-600">Cancelar</button>
              <button onClick={handleReasignar} disabled={guardandoReasignar} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-xs font-bold disabled:opacity-50">
                {guardandoReasignar ? "Reasignando…" : "Confirmar Reasignación"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Editar Datos del Pendiente (CRUD Update) */}
      {seleccionadoEditar && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-800">Editar {seleccionadoEditar.pen}</h3>
              <button onClick={() => setSeleccionadoEditar(null)} className="text-slate-400 hover:text-slate-600 font-bold">✕</button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">PO</label>
                <input
                  type="text"
                  value={editForm.po}
                  onChange={(e) => setEditForm({ ...editForm, po: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Factura *</label>
                <input
                  type="text"
                  value={editForm.factura}
                  onChange={(e) => setEditForm({ ...editForm, factura: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Proveedor</label>
                <input
                  type="text"
                  value={editForm.proveedor}
                  onChange={(e) => setEditForm({ ...editForm, proveedor: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Fecha Factura</label>
                <input
                  type="date"
                  value={editForm.fecha_factura}
                  onChange={(e) => setEditForm({ ...editForm, fecha_factura: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Motivo</label>
                <select
                  value={editForm.motivo}
                  onChange={(e) => setEditForm({ ...editForm, motivo: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white"
                >
                  <option value={editForm.motivo}>{editForm.motivo}</option>
                  {motivosList.map((m) => (
                    <option key={m.id} value={m.motivo}>{m.motivo}</option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Comentarios de almacén</label>
                <textarea
                  rows={2}
                  value={editForm.comentarios_almacen}
                  onChange={(e) => setEditForm({ ...editForm, comentarios_almacen: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm resize-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setSeleccionadoEditar(null)} className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-600">Cancelar</button>
              <button onClick={handleGuardarEdicion} disabled={guardandoEditar} className="px-4 py-2 bg-violet-600 text-white rounded-lg text-xs font-bold disabled:opacity-50">
                {guardandoEditar ? "Guardando…" : "Guardar Cambios"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}