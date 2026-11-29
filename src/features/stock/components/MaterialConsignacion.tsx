import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { Mail, Plus, History, Save, Search, AlertTriangle, CheckCircle2 } from "lucide-react";

interface Props {
  usuarioId: string;
  usuarioEmail: string;
  refreshTrigger?: number;
  onDataChanged?: () => void;
}

interface GinPoRow {
  id: number;
  req_cancell: string | null;
  requestor: string | null;
  item_code: string | null;
  description: string | null;
  po_number: string | null;
  buyer_name: string | null;
  vendor_name: string | null;
  quantity: string | null;
  po_units: string | null;
  pocurr_code: string | null;
  unit_price: string | null;
  org_code: string | null;
}

interface ConfigOrden {
  id?: number;
  po_number: string;
  vendor_name: string;
  org_code: string;
  correo_proveedor: string;
  copias_correo: string;
  dias_entrega: number;
  tipo_proveedor: "LOCAL" | "FORANEO";
  pos_complementarias: string;
  monto_extra_po: number;
}

interface FilaConsignacion {
  key: string;
  item_code: string;
  description: string;
  org_code: string;
  uom: string;
  pocurr_code: string;
  unit_price: number;
  cantidad_po: number;
  stock_sistema: number;
  stock_fisico: number;
  stock_minimo: number;
  stock_maximo: number;
  cantidad_a_solicitar: number;
  seleccionado: boolean;
  req_cancelado: boolean;
  fecha_entrega_acordada: string;
  fecha_reprogramada: string;
  motivo_no_entrega: string;
}

function parseNum(val: unknown): number {
  if (val === null || val === undefined || val === "") return 0;
  const limpio = String(val).replace(/[^0-9.-]/g, "");
  const n = parseFloat(limpio);
  return Number.isNaN(n) ? 0 : n;
}

export function MaterialConsignacion({ usuarioId, usuarioEmail, refreshTrigger = 0, onDataChanged }: Props) {
  const [poInput, setPoInput] = useState("");
  const [poActiva, setPoActiva] = useState("");
  const [loading, setLoading] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const [configPo, setConfigPo] = useState<ConfigOrden>({
    po_number: "",
    vendor_name: "",
    org_code: "",
    correo_proveedor: "",
    copias_correo: "",
    dias_entrega: 0,
    tipo_proveedor: "LOCAL",
    pos_complementarias: "",
    monto_extra_po: 0,
  });

  const [nuevaPoComplementaria, setNuevaPoComplementaria] = useState("");
  const [extraComplementaria, setExtraComplementaria] = useState("");

  const [filas, setFilas] = useState<FilaConsignacion[]>([]);
  const [historial, setHistorial] = useState<any[]>([]);
  const [mostrarHistorial, setMostrarHistorial] = useState(false);

  useEffect(() => {
    void cargarHistorial();
    if (poActiva && refreshTrigger > 0) {
      void cargarOrdenCompra(poActiva, true);
    }
  }, [refreshTrigger]);

  const cargarHistorial = async () => {
    try {
      const { data, error } = await supabase
        .from("consignacion_solicitudes")
        .select("*")
        .order("creado_en", { ascending: false })
        .limit(200);
      if (!error && data) {
        setHistorial(data);
      }
    } catch (e) {
      console.error("Error cargando historial consignación:", e);
    }
  };

  const cargarOrdenCompra = async (poOverride?: string, silencioso = false) => {
    const poLimpia = (poOverride ?? poInput).trim().toUpperCase();
    if (!poLimpia) {
      toast.error("Ingresa un número de orden de compra (PO)");
      return;
    }

    if (!silencioso) setLoading(true);
    try {
      const { data: poRows, error: poErr } = await supabase
        .from("gin_po_index")
        .select("*")
        .ilike("po_number", poLimpia)
        .order("id", { ascending: true });

      if (poErr) throw poErr;

      const rowsPo = (poRows || []) as GinPoRow[];
      if (rowsPo.length === 0) {
        if (!silencioso) toast.error(`No se encontraron registros para la PO ${poLimpia} en gin_po_index`);
        setPoActiva("");
        setFilas([]);
        return;
      }

      const vendorPrincipal = rowsPo.find(r => r.vendor_name)?.vendor_name || "PROVEEDOR SIN NOMBRE";
      const orgPrincipal = rowsPo.find(r => r.org_code)?.org_code || "";

      const { data: ordenGuardada } = await supabase
        .from("consignacion_ordenes")
        .select("*")
        .eq("po_number", poLimpia)
        .maybeSingle();

      const configInicial: ConfigOrden = ordenGuardada
        ? {
            id: ordenGuardada.id,
            po_number: poLimpia,
            vendor_name: ordenGuardada.vendor_name || vendorPrincipal,
            org_code: ordenGuardada.org_code || orgPrincipal,
            correo_proveedor: ordenGuardada.correo_proveedor || "",
            copias_correo: ordenGuardada.copias_correo || "",
            dias_entrega: Number(ordenGuardada.dias_entrega) || 0,
            tipo_proveedor: ordenGuardada.tipo_proveedor === "FORANEO" ? "FORANEO" : "LOCAL",
            pos_complementarias: ordenGuardada.pos_complementarias || "",
            monto_extra_po: Number(ordenGuardada.monto_extra_po) || 0,
          }
        : {
            po_number: poLimpia,
            vendor_name: vendorPrincipal,
            org_code: orgPrincipal,
            correo_proveedor: "",
            copias_correo: "",
            dias_entrega: 0,
            tipo_proveedor: "LOCAL",
            pos_complementarias: "",
            monto_extra_po: 0,
          };

      setConfigPo(configInicial);
      setPoActiva(poLimpia);

      const codigosUnicos = Array.from(
        new Set(rowsPo.map(r => (r.item_code || "").trim().toUpperCase()).filter(Boolean))
      );

      const [{ data: stockRows }, { data: itemsGuardados }] = await Promise.all([
        codigosUnicos.length > 0
          ? supabase.from("stock_almacen").select("code, quantity, cantidad, organization_code").in("code", codigosUnicos)
          : Promise.resolve({ data: [] as any[] }),
        supabase.from("consignacion_items_po").select("*").eq("po_number", poLimpia),
      ]);

      const mapaStock: Record<string, { sistema: number; fisico: number }> = {};
      (stockRows || []).forEach((s: any) => {
        const c = String(s.code || "").trim().toUpperCase();
        const org = String(s.organization_code || "").trim().toUpperCase();
        const keyExacto = `${c}|${org}`;
        if (!mapaStock[keyExacto]) mapaStock[keyExacto] = { sistema: 0, fisico: 0 };
        mapaStock[keyExacto].sistema += parseNum(s.quantity);
        if (s.cantidad !== null && s.cantidad !== undefined) {
          mapaStock[keyExacto].fisico += parseNum(s.cantidad);
        }

        if (!mapaStock[c]) mapaStock[c] = { sistema: 0, fisico: 0 };
        mapaStock[c].sistema += parseNum(s.quantity);
        if (s.cantidad !== null && s.cantidad !== undefined) {
          mapaStock[c].fisico += parseNum(s.cantidad);
        }
      });

      const mapaGuardado: Record<string, any> = {};
      (itemsGuardados || []).forEach((g: any) => {
        const k = `${String(g.item_code || "").trim().toUpperCase()}|${String(g.org_code || "").trim().toUpperCase()}`;
        mapaGuardado[k] = g;
      });

      // Consolidar por item_code + org_code dentro de la misma PO
      const consolidado: Record<string, FilaConsignacion> = {};
      rowsPo.forEach(r => {
        const code = (r.item_code || "").trim().toUpperCase();
        if (!code) return;
        const org = (r.org_code || orgPrincipal || "").trim().toUpperCase();
        const key = `${code}|${org}`;
        const cantPo = parseNum(r.quantity);
        const unitPrice = parseNum(r.unit_price);
        const cancelado = Boolean(r.req_cancell && String(r.req_cancell).trim().length > 0);

        if (!consolidado[key]) {
          const stockMatch = mapaStock[key] || mapaStock[code] || { sistema: 0, fisico: 0 };
          const saved = mapaGuardado[key];
          const minimo = saved ? parseNum(saved.stock_minimo) : 0;
          const maximo = saved ? parseNum(saved.stock_maximo) : 0;
          const sugerido =
            saved && saved.cantidad_a_solicitar !== null && saved.cantidad_a_solicitar !== undefined
              ? parseNum(saved.cantidad_a_solicitar)
              : maximo > stockMatch.fisico
                ? Number((maximo - stockMatch.fisico).toFixed(2))
                : 0;

          consolidado[key] = {
            key,
            item_code: code,
            description: r.description || saved?.description || "",
            org_code: org,
            uom: r.po_units || saved?.uom || "",
            pocurr_code: r.pocurr_code || saved?.pocurr_code || "USD",
            unit_price: unitPrice > 0 ? unitPrice : parseNum(saved?.unit_price),
            cantidad_po: cantPo,
            stock_sistema: stockMatch.sistema,
            stock_fisico: stockMatch.fisico,
            stock_minimo: minimo,
            stock_maximo: maximo,
            cantidad_a_solicitar: saved ? sugerido : 0,
            seleccionado: saved ? Boolean(saved.seleccionado) : false,
            req_cancelado: cancelado,
            fecha_entrega_acordada: saved?.fecha_entrega_acordada || "",
            fecha_reprogramada: saved?.fecha_reprogramada || "",
            motivo_no_entrega: saved?.motivo_no_entrega || "",
          };
        } else {
          consolidado[key].cantidad_po = Number((consolidado[key].cantidad_po + cantPo).toFixed(4));
          if (unitPrice > 0) consolidado[key].unit_price = unitPrice;
          if (cancelado) consolidado[key].req_cancelado = true;
        }
      });

      const listaFinal = Object.values(consolidado).sort((a, b) => a.item_code.localeCompare(b.item_code));
      setFilas(listaFinal);
      if (!silencioso) {
        toast.success(`PO ${poLimpia}: ${listaFinal.length} material(es) cargados`);
      }
    } catch (e) {
      if (!silencioso) toast.error("Error al consultar PO: " + (e as Error).message);
    } finally {
      if (!silencioso) setLoading(false);
    }
  };

  const agregarPoComplementaria = () => {
    const poComp = nuevaPoComplementaria.trim().toUpperCase();
    const extraNum = parseNum(extraComplementaria);
    if (!poComp && extraNum <= 0) {
      toast.error("Indica una PO complementaria o un monto adicional");
      return;
    }
    const listaActual = configPo.pos_complementarias
      ? configPo.pos_complementarias.split(",").map(s => s.trim()).filter(Boolean)
      : [];
    if (poComp && !listaActual.includes(poComp)) {
      listaActual.push(poComp);
    }
    setConfigPo(prev => ({
      ...prev,
      pos_complementarias: listaActual.join(", "),
      monto_extra_po: Number((prev.monto_extra_po + extraNum).toFixed(2)),
    }));
    setNuevaPoComplementaria("");
    setExtraComplementaria("");
    toast.success("Orden complementaria agregada al control de saldo");
  };

  const actualizarFila = (key: string, cambios: Partial<FilaConsignacion>) => {
    setFilas(prev =>
      prev.map(f => {
        if (f.key !== key) return f;
        const next = { ...f, ...cambios };
        if ("stock_minimo" in cambios || "stock_maximo" in cambios) {
          if (next.stock_maximo > 0 && next.stock_fisico <= next.stock_minimo) {
            const diffMax = Math.max(0, Number((next.stock_maximo - next.stock_fisico).toFixed(2)));
            next.cantidad_a_solicitar = diffMax;
            if (diffMax > 0) next.seleccionado = true;
          }
        }
        return next;
      })
    );
  };

  const guardarConfiguracionYFilas = async (mostrarToast = true) => {
    if (!poActiva) return false;
    setGuardando(true);
    try {
      const ahora = new Date().toISOString();
      const { error: errOrden } = await supabase.from("consignacion_ordenes").upsert(
        [
          {
            po_number: poActiva,
            vendor_name: configPo.vendor_name,
            org_code: configPo.org_code,
            correo_proveedor: configPo.correo_proveedor.trim(),
            copias_correo: configPo.copias_correo.trim(),
            dias_entrega: Number(configPo.dias_entrega) || 0,
            tipo_proveedor: configPo.tipo_proveedor,
            pos_complementarias: configPo.pos_complementarias,
            monto_extra_po: Number(configPo.monto_extra_po) || 0,
            user_id: usuarioId,
            creado_por: usuarioEmail,
            actualizado_por: usuarioEmail,
            actualizado_en: ahora,
          },
        ],
        { onConflict: "po_number" }
      );
      if (errOrden) throw errOrden;

      if (filas.length > 0) {
        const payloadItems = filas.map(f => ({
          po_number: poActiva,
          item_code: f.item_code,
          description: f.description,
          org_code: f.org_code,
          uom: f.uom,
          pocurr_code: f.pocurr_code,
          unit_price: f.unit_price,
          cantidad_po: f.cantidad_po,
          stock_minimo: f.stock_minimo,
          stock_maximo: f.stock_maximo,
          cantidad_a_solicitar: f.cantidad_a_solicitar,
          seleccionado: f.seleccionado,
          fecha_entrega_acordada: f.fecha_entrega_acordada || null,
          fecha_reprogramada: f.fecha_reprogramada || null,
          motivo_no_entrega: f.motivo_no_entrega || null,
          user_id: usuarioId,
          creado_por: usuarioEmail,
          actualizado_por: usuarioEmail,
          actualizado_en: ahora,
        }));

        const { error: errItems } = await supabase
          .from("consignacion_items_po")
          .upsert(payloadItems, { onConflict: "po_number,item_code,org_code" });
        if (errItems) throw errItems;
      }

      if (mostrarToast) toast.success(`Configuración y control de PO ${poActiva} guardados`);
      onDataChanged?.();
      return true;
    } catch (e) {
      toast.error("Error al guardar: " + (e as Error).message);
      return false;
    } finally {
      setGuardando(false);
    }
  };

  const resumenSaldo = useMemo(() => {
    const totalPoOriginal = filas.reduce((acc, f) => acc + f.cantidad_po * f.unit_price, 0);
    const totalPoDisponible = totalPoOriginal + (Number(configPo.monto_extra_po) || 0);
    const yaSolicitadoHist = historial
      .filter(h => String(h.po_number || "").toUpperCase() === poActiva)
      .reduce((acc, h) => acc + parseNum(h.importe_solicitado || parseNum(h.cantidad_solicitada) * parseNum(h.unit_price)), 0);
    const seleccionActualImporte = filas
      .filter(f => f.seleccionado && f.cantidad_a_solicitar > 0)
      .reduce((acc, f) => acc + f.cantidad_a_solicitar * f.unit_price, 0);

    const saldoRestante = totalPoDisponible - yaSolicitadoHist - seleccionActualImporte;
    const pctRestante = totalPoDisponible > 0 ? Math.round((saldoRestante / totalPoDisponible) * 100) : 0;

    return {
      totalPoDisponible,
      yaSolicitadoHist,
      seleccionActualImporte,
      saldoRestante,
      pctRestante,
    };
  }, [filas, configPo.monto_extra_po, historial, poActiva]);

  const itemsSeleccionados = useMemo(
    () => filas.filter(f => f.seleccionado && f.cantidad_a_solicitar > 0),
    [filas]
  );

  const enviarPedidoPorCorreo = async () => {
    if (!poActiva) return;
    if (itemsSeleccionados.length === 0) {
      toast.error("Selecciona al menos un material con cantidad a solicitar mayor a 0");
      return;
    }
    if (!configPo.correo_proveedor.trim()) {
      toast.error("Captura el correo del proveedor antes de enviar el pedido");
      return;
    }

    const okGuardado = await guardarConfiguracionYFilas(false);
    if (!okGuardado) return;

    try {
      const registrosHistorial = itemsSeleccionados.map(f => ({
        po_number: poActiva,
        vendor_name: configPo.vendor_name,
        correo_proveedor: configPo.correo_proveedor.trim(),
        copias_correo: configPo.copias_correo.trim(),
        item_code: f.item_code,
        description: f.description,
        org_code: f.org_code,
        stock_sistema: f.stock_sistema,
        stock_fisico: f.stock_fisico,
        stock_minimo: f.stock_minimo,
        stock_maximo: f.stock_maximo,
        cantidad_solicitada: f.cantidad_a_solicitar,
        unit_price: f.unit_price,
        importe_solicitado: Number((f.cantidad_a_solicitar * f.unit_price).toFixed(4)),
        fecha_entrega_acordada: f.fecha_entrega_acordada || null,
        fecha_reprogramada: f.fecha_reprogramada || null,
        motivo_no_entrega: f.motivo_no_entrega || null,
        estado_entrega: f.fecha_reprogramada ? "REPROGRAMADO" : "SOLICITADO",
        user_id: usuarioId,
        solicitado_por: usuarioEmail,
      }));

      const { error } = await supabase.from("consignacion_solicitudes").insert(registrosHistorial);
      if (error) throw error;

      await cargarHistorial();
      onDataChanged?.();

      const asunto = `Solicitud de Material Consignación - PO ${poActiva}`;
      const lineasCorreo = [
        `PO: ${poActiva}`,
        "",
        "Materiales a solicitar:",
        ...itemsSeleccionados.map(i => `- Código: ${i.item_code} | Cantidad a solicitar: ${i.cantidad_a_solicitar}`),
      ].join("\n");

      const ccParam = configPo.copias_correo.trim()
        ? `&cc=${encodeURIComponent(configPo.copias_correo.trim())}`
        : "";
      const mailtoUrl = `mailto:${encodeURIComponent(configPo.correo_proveedor.trim())}?subject=${encodeURIComponent(asunto)}${ccParam}&body=${encodeURIComponent(lineasCorreo)}`;

      window.location.href = mailtoUrl;
      toast.success(`Pedido de PO ${poActiva} guardado en historial y correo preparado`);
    } catch (e) {
      toast.error("Error al registrar solicitud: " + (e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      {/* BUSCADOR DE PO Y BOTÓN DE HISTORIAL */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-800">📦 Material de Consignación por Orden de Compra</h2>
            <p className="text-xs text-slate-500">Consulta la PO en gin_po_index, define mínimos/máximos, fechas de entrega y genera el correo al proveedor.</p>
          </div>
          <button
            type="button"
            onClick={() => setMostrarHistorial(prev => !prev)}
            className="px-4 py-2 bg-slate-800 text-white rounded-lg text-xs font-bold hover:bg-slate-700 flex items-center gap-2 self-start md:self-auto"
          >
            <History className="w-4 h-4" />
            {mostrarHistorial ? "Ocultar Historial" : `Historial (${historial.length})`}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={poInput}
            onChange={e => setPoInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === "Enter") void cargarOrdenCompra();
            }}
            placeholder="Número de Orden de Compra (PO)..."
            className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm uppercase outline-none focus:border-blue-500 font-semibold"
          />
          <button
            type="button"
            onClick={() => void cargarOrdenCompra()}
            disabled={loading}
            className="px-5 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <Search className="w-4 h-4" />
            {loading ? "Buscando..." : "Cargar PO"}
          </button>
        </div>
      </div>

      {/* HISTORIAL DE SOLICITUDES */}
      {mostrarHistorial && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-800">📋 Historial de Pedidos Solicitados</h3>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-800 text-white sticky top-0">
                <tr>
                  <th className="p-2">Fecha</th>
                  <th className="p-2">PO</th>
                  <th className="p-2">Proveedor</th>
                  <th className="p-2">Código</th>
                  <th className="p-2">Descripción</th>
                  <th className="p-2 text-right">Solicitado</th>
                  <th className="p-2">Entrega</th>
                  <th className="p-2">Reprogramación</th>
                  <th className="p-2">Motivo no entrega</th>
                  <th className="p-2">Solicitó</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historial.map(h => (
                  <tr key={h.id} className="hover:bg-slate-50">
                    <td className="p-2 whitespace-nowrap text-slate-500">
                      {h.creado_en ? new Date(h.creado_en).toLocaleString("es-MX", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—"}
                    </td>
                    <td className="p-2 font-mono font-bold text-blue-700">{h.po_number}</td>
                    <td className="p-2 font-semibold text-slate-700">{h.vendor_name || "—"}</td>
                    <td className="p-2 font-mono font-bold text-slate-800">{h.item_code}</td>
                    <td className="p-2 max-w-[180px] truncate text-slate-600">{h.description || "—"}</td>
                    <td className="p-2 text-right font-bold text-emerald-700">{h.cantidad_solicitada}</td>
                    <td className="p-2 whitespace-nowrap">{h.fecha_entrega_acordada || "—"}</td>
                    <td className="p-2 whitespace-nowrap text-amber-700 font-semibold">{h.fecha_reprogramada || "—"}</td>
                    <td className="p-2 max-w-[180px] truncate text-rose-700">{h.motivo_no_entrega || "—"}</td>
                    <td className="p-2 text-slate-500">{h.solicitado_por ? String(h.solicitado_por).split("@")[0] : "—"}</td>
                  </tr>
                ))}
                {historial.length === 0 && (
                  <tr>
                    <td colSpan={10} className="p-6 text-center text-slate-400">Aún no hay solicitudes registradas.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DETALLE DE LA PO ACTIVA */}
      {poActiva && (
        <>
          {/* DATOS DE PROVEEDOR, CORREO, TIEMPO DE ENTREGA, SALDO Y PO COMPLEMENTARIA */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="bg-blue-600 text-white font-mono font-bold text-sm px-3 py-1 rounded-lg">
                    PO: {poActiva}
                  </span>
                  <span className="text-base font-extrabold text-slate-800">
                    Proveedor: {configPo.vendor_name}
                  </span>
                  {configPo.org_code && (
                    <span className="bg-slate-100 text-slate-700 text-xs font-bold px-2.5 py-1 rounded">
                      Org: {configPo.org_code}
                    </span>
                  )}
                </div>
                {configPo.pos_complementarias && (
                  <div className="text-xs text-indigo-700 font-semibold mt-1">
                    POs Complementarias: {configPo.pos_complementarias} (Extra: +${Number(configPo.monto_extra_po || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })})
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void guardarConfiguracionYFilas(true)}
                  disabled={guardando}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-slate-300"
                >
                  <Save className="w-4 h-4" />
                  {guardando ? "Guardando..." : "Guardar Avance"}
                </button>
                <button
                  type="button"
                  onClick={() => void enviarPedidoPorCorreo()}
                  disabled={guardando || itemsSeleccionados.length === 0}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 shadow"
                >
                  <Mail className="w-4 h-4" />
                  Enviar Correo ({itemsSeleccionados.length})
                </button>
              </div>
            </div>

            {/* SALDO DE LA PO */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-500">Monto Total PO (+ Comp.)</div>
                <div className="text-base font-extrabold text-slate-800">
                  ${resumenSaldo.totalPoDisponible.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-500">Ya Solicitado (Historial)</div>
                <div className="text-base font-extrabold text-indigo-700">
                  ${resumenSaldo.yaSolicitadoHist.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-500">Selección Actual</div>
                <div className="text-base font-extrabold text-blue-700">
                  ${resumenSaldo.seleccionActualImporte.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-500">Saldo Restante PO</div>
                <div className={`text-base font-extrabold flex items-center gap-1.5 ${resumenSaldo.pctRestante <= 15 ? "text-rose-600" : "text-emerald-700"}`}>
                  {resumenSaldo.pctRestante <= 15 ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                  ${resumenSaldo.saldoRestante.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ({resumenSaldo.pctRestante}%)
                </div>
              </div>
            </div>

            {/* FORMULARIO DE CORREO, COPIAS, DÍAS, LOCAL/FORÁNEO Y COMPLEMENTARIA */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Correo del Proveedor (Para)</label>
                <input
                  type="email"
                  value={configPo.correo_proveedor}
                  onChange={e => setConfigPo(prev => ({ ...prev, correo_proveedor: e.target.value }))}
                  placeholder="proveedor@empresa.com"
                  className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Copias de Correo (CC)</label>
                <input
                  type="text"
                  value={configPo.copias_correo}
                  onChange={e => setConfigPo(prev => ({ ...prev, copias_correo: e.target.value }))}
                  placeholder="compras@empresa.com, almacen@empresa.com"
                  className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Días que tarda el proveedor</label>
                <input
                  type="number"
                  min={0}
                  value={configPo.dias_entrega}
                  onChange={e => setConfigPo(prev => ({ ...prev, dias_entrega: Math.max(0, parseInt(e.target.value || "0", 10) || 0) }))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Tipo de Proveedor</label>
                <select
                  value={configPo.tipo_proveedor}
                  onChange={e => setConfigPo(prev => ({ ...prev, tipo_proveedor: e.target.value === "FORANEO" ? "FORANEO" : "LOCAL" }))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white font-semibold outline-none focus:border-blue-500"
                >
                  <option value="LOCAL">LOCAL</option>
                  <option value="FORANEO">FORÁNEO</option>
                </select>
              </div>
            </div>

            {/* ORDEN DE COMPRA COMPLEMENTARIA */}
            <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3 flex flex-col md:flex-row items-stretch md:items-end gap-2">
              <div className="flex-1">
                <label className="block text-[11px] font-bold text-indigo-900 mb-1">Orden de Compra Complementaria (PO Extra)</label>
                <input
                  type="text"
                  value={nuevaPoComplementaria}
                  onChange={e => setNuevaPoComplementaria(e.target.value)}
                  placeholder="Ej. PO-450123"
                  className="w-full border border-indigo-300 bg-white rounded-lg px-3 py-1.5 text-sm uppercase outline-none focus:border-indigo-500"
                />
              </div>
              <div className="w-full md:w-44">
                <label className="block text-[11px] font-bold text-indigo-900 mb-1">Monto Adicional ($)</label>
                <input
                  type="number"
                  step="0.01"
                  value={extraComplementaria}
                  onChange={e => setExtraComplementaria(e.target.value)}
                  placeholder="0.00"
                  className="w-full border border-indigo-300 bg-white rounded-lg px-3 py-1.5 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <button
                type="button"
                onClick={agregarPoComplementaria}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Agregar PO Complementaria
              </button>
            </div>
          </div>

          {/* TABLA DE MATERIALES DE LA PO */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-[1460px] w-full text-xs text-left">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    <th className="p-2 text-center w-10">Pedir</th>
                    <th className="p-2">Código</th>
                    <th className="p-2">Descripción</th>
                    <th className="p-2">Org</th>
                    <th className="p-2 text-right">Stock Sistema</th>
                    <th className="p-2 text-right">Stock Físico</th>
                    <th className="p-2 text-right w-24">Mínimo</th>
                    <th className="p-2 text-right w-24">Máximo</th>
                    <th className="p-2 text-right w-28">A Solicitar</th>
                    <th className="p-2 w-36">Fecha Entrega</th>
                    <th className="p-2 w-36">Reprogramación</th>
                    <th className="p-2 min-w-[200px]">Motivo No Entrega</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filas.map(f => (
                    <tr key={f.key} className={`hover:bg-blue-50/50 ${f.seleccionado ? "bg-emerald-50/30" : ""}`}>
                      <td className="p-2 text-center">
                        <input
                          type="checkbox"
                          checked={f.seleccionado}
                          onChange={e => actualizarFila(f.key, { seleccionado: e.target.checked })}
                          className="w-4 h-4 cursor-pointer"
                        />
                      </td>
                      <td className="p-2 font-mono font-bold text-blue-700 whitespace-nowrap">
                        <div>{f.item_code}</div>
                        {f.req_cancelado && (
                          <span className="inline-block bg-rose-100 text-rose-700 text-[10px] px-1.5 py-0.5 rounded mt-0.5">
                            Req Cancelada
                          </span>
                        )}
                      </td>
                      <td className="p-2 text-slate-700 max-w-[240px]">
                        <div className="line-clamp-2">{f.description}</div>
                        <div className="text-[10px] text-slate-400">
                          PO Cant: {f.cantidad_po} {f.uom} | P.U.: ${f.unit_price} {f.pocurr_code}
                        </div>
                      </td>
                      <td className="p-2 font-semibold text-slate-600">{f.org_code || "—"}</td>
                      <td className="p-2 text-right font-semibold text-slate-700">{f.stock_sistema}</td>
                      <td className="p-2 text-right font-bold text-blue-700">{f.stock_fisico}</td>
                      <td className="p-2 text-right">
                        <input
                          type="number"
                          value={f.stock_minimo}
                          onChange={e => actualizarFila(f.key, { stock_minimo: parseNum(e.target.value) })}
                          className="w-20 border border-slate-300 rounded px-2 py-1 text-right text-xs"
                        />
                      </td>
                      <td className="p-2 text-right">
                        <input
                          type="number"
                          value={f.stock_maximo}
                          onChange={e => actualizarFila(f.key, { stock_maximo: parseNum(e.target.value) })}
                          className="w-20 border border-slate-300 rounded px-2 py-1 text-right text-xs"
                        />
                      </td>
                      <td className="p-2 text-right">
                        <input
                          type="number"
                          value={f.cantidad_a_solicitar}
                          onChange={e =>
                            actualizarFila(f.key, {
                              cantidad_a_solicitar: parseNum(e.target.value),
                              seleccionado: parseNum(e.target.value) > 0 ? true : f.seleccionado,
                            })
                          }
                          className="w-24 border border-emerald-400 bg-white rounded px-2 py-1 text-right text-xs font-bold text-emerald-800"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="date"
                          value={f.fecha_entrega_acordada}
                          onChange={e => actualizarFila(f.key, { fecha_entrega_acordada: e.target.value })}
                          className="w-full border border-slate-300 rounded px-1.5 py-1 text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="date"
                          value={f.fecha_reprogramada}
                          onChange={e => actualizarFila(f.key, { fecha_reprogramada: e.target.value })}
                          className="w-full border border-amber-300 rounded px-1.5 py-1 text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={f.motivo_no_entrega}
                          onChange={e => actualizarFila(f.key, { motivo_no_entrega: e.target.value })}
                          placeholder="Motivo si no entregan..."
                          className="w-full border border-slate-300 rounded px-2 py-1 text-xs"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}