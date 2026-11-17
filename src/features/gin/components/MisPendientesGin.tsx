import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Clock, ExternalLink, FileText, Image as ImageIcon, RefreshCw } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { useUsuarios } from "@/hooks/useUsuarios";
import {
  cerrarPendienteGinPorPen,
  listarPendientesGinAgrupados,
  type GinPendienteAgrupado,
} from "../services/ginService";

export function MisPendientesGin() {
  const { usuario } = useAuthStore();
  const { usuarios } = useUsuarios();
  const esComprador = usuario?.rol === "comprador";
  const [compradorSimuladoUid, setCompradorSimuladoUid] = useState("");

  const listaCompradores = useMemo(
    () =>
      Object.values(usuarios)
        .filter((u) => u.rol === "comprador")
        .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [usuarios]
  );

  const compradorSimulado = useMemo(
    () => listaCompradores.find((c) => c.uid === compradorSimuladoUid) || null,
    [listaCompradores, compradorSimuladoUid]
  );

  const [pendientes, setPendientes] = useState<GinPendienteAgrupado[]>([]);
  const [cargando, setCargando] = useState(true);
  const [filtroEstatus, setFiltroEstatus] = useState<"Pendiente" | "Cerrado" | "todos">("Pendiente");
  const [busqueda, setBusqueda] = useState("");
  const [seleccionado, setSeleccionado] = useState<GinPendienteAgrupado | null>(null);
  const [ginsInput, setGinsInput] = useState("");
  const [comentariosCierre, setComentariosCierre] = useState("");
  const [guardandoCierre, setGuardandoCierre] = useState(false);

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
    if (!seleccionado) return;
    if (!ginsInput.trim()) {
      toast.error("Ingresa el número de GINS para cerrar el pendiente");
      return;
    }
    setGuardandoCierre(true);
    try {
      await cerrarPendienteGinPorPen(seleccionado.pen, {
        gins: ginsInput.trim().toUpperCase(),
        comentarios_comprador: comentariosCierre.trim(),
      });
      toast.success(`Pendiente ${seleccionado.pen} cerrado correctamente`);
      setSeleccionado(null);
      setGinsInput("");
      setComentariosCierre("");
      await cargar();
    } catch (e) {
      toast.error("Error al cerrar: " + (e as Error).message);
    } finally {
      setGuardandoCierre(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800">
            {esComprador ? "Mis Pendientes GIN" : "Bandeja General de Pendientes GIN"}
          </h2>
          <p className="text-xs text-slate-500">
            {esComprador
              ? `Pendientes asignados a ${usuario?.nombre}`
              : "Todos los registros históricos y activos en Supabase"}
          </p>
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

                {p.estatus === "Pendiente" && (
                  <button
                    onClick={() => {
                      setSeleccionado(p);
                      setGinsInput("");
                      setComentariosCierre("");
                    }}
                    className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-bold"
                  >
                    Cerrar Pendiente
                  </button>
                )}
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
                  <strong>Comentarios del comprador:</strong> {p.comentarios_comprador}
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

              {/* Evidencias */}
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

      {/* Modal para cerrar pendiente */}
      {seleccionado && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-800">
                Cerrar {seleccionado.pen}
              </h3>
              <button
                onClick={() => setSeleccionado(null)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Número de GINS *
                </label>
                <input
                  type="text"
                  value={ginsInput}
                  onChange={(e) => setGinsInput(e.target.value)}
                  placeholder="Ej. 414372755"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm uppercase outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Comentarios del comprador
                </label>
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
              <button
                onClick={() => setSeleccionado(null)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-600"
              >
                Cancelar
              </button>
              <button
                onClick={handleCerrar}
                disabled={guardandoCierre}
                className="px-4 py-2 bg-green-600 text-white rounded-lg text-xs font-bold disabled:opacity-50"
              >
                {guardandoCierre ? "Guardando…" : "Confirmar Cierre"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}