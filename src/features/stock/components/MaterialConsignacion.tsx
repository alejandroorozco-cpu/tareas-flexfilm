import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { Mail, Plus, History, Save, Search, ListChecks, X, Layers, MapPin, Building2 } from "lucide-react";

const GAS_CORREO_URL =
  "https://script.google.com/macros/s/AKfycby5KAhHBftxIMrmdTroMnxs1YjUCHv8pvP5gbEtc55c3iWLn7DsXxE4jDHf8OHN1kY95A/exec";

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
  detalle_po: string;
}

interface FilaConsignacion {
  key: string;
  po_origen: string;
  es_complementaria: boolean;
  item_code: string;
  description: string;
  org_code: string;
  uom: string;
  pocurr_code: string;
  unit_price: number;
  cantidad_po: number;
  cantidad_inicial_max: number;
  cantidad_restante: number;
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

interface RegistroStockDetalle {
  code: string;
  organization_code: string;
  ubicacion: string;
  cantidad_fisica: number;
  cantidad_sistema: number;
}

function parseNum(val: unknown): number {
  if (val === null || val === undefined || val === "") return 0;
  const limpio = String(val).replace(/[^0-9.-]/g, "");
  const n = parseFloat(limpio);
  return Number.isNaN(n) ? 0 : n;
}

function parsearCorreos(texto: string): string[] {
  return Array.from(
    new Set(
      String(texto || "")
        .split(/[\s,;]+/)
        .map(c => c.trim())
        .filter(c => c.includes("@"))
    )
  );
}

function formatearFechaCorta(isoDate: string): string {
  if (!isoDate) return "";
  const partes = isoDate.split("-");
  if (partes.length === 3) {
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }
  return isoDate;
}

function extraerUbicacion(row: any): string {
  const candidatos = [
    row?.locator_code,
    row?.location,
    row?.ubicacion,
    row?.subinventory_code,
    row?.almacen,
    row?.rack,
  ];
  const encontrada = candidatos.find(v => v !== null && v !== undefined && String(v).trim() !== "");
  return encontrada ? String(encontrada).trim() : "Sin ubicacion";
}

export function MaterialConsignacion({ usuarioId, usuarioEmail, refreshTrigger = 0, onDataChanged }: Props) {
  const [poInput, setPoInput] = useState("");
  const [proveedorFiltro, setProveedorFiltro] = useState("");
  const [posDelProveedor, setPosDelProveedor] = useState<{ po_number: string; vendor_name: string; org_code: string }[]>([]);
  const [poActiva, setPoActiva] = useState("");
  const [pantallaAbierta, setPantallaAbierta] = useState(false);
  const [loading, setLoading] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [enviandoCorreo, setEnviandoCorreo] = useState(false);

  const [codigoModal, setCodigoModal] = useState<string | null>(null);
  const [stockModalRows, setStockModalRows] = useState<RegistroStockDetalle[]>([]);
  const [cargandoStockModal, setCargandoStockModal] = useState(false);

  const [nuevoCorreoPara, setNuevoCorreoPara] = useState("");
  const [nuevoCorreoCc, setNuevoCorreoCc] = useState("");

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
    detalle_po: "",
  });

  const [nuevaPoComplementaria, setNuevaPoComplementaria] = useState("");
  const [cargandoComplementaria, setCargandoComplementaria] = useState(false);

  const [motivosCompartidos, setMotivosCompartidos] = useState<string[]>([
    "Problemas de pago",
    "Falta de material en planta del proveedor",
    "Retraso en transporte / fletera",
  ]);
  const [nuevoMotivo, setNuevoMotivo] = useState("");

  const [ordenesGuardadas, setOrdenesGuardadas] = useState<any[]>([]);
  const [filas, setFilas] = useState<FilaConsignacion[]>([]);
  const [historial, setHistorial] = useState<any[]>([]);
  const [mostrarHistorial, setMostrarHistorial] = useState(false);

  useEffect(() => {
    void cargarHistorial();
    void cargarOrdenesGuardadas();
    void cargarMotivosCompartidos();
    if (poActiva && refreshTrigger > 0) {
      void cargarOrdenCompra(poActiva, true, false);
    }
  }, [refreshTrigger]);

  // Buscar POs por proveedor cuando cambia el filtro de proveedor
  useEffect(() => {
    const prov = proveedorFiltro.trim();
    if (prov.length < 2) {
      setPosDelProveedor([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const { data, error } = await supabase
          .from("gin_po_index")
          .select("po_number, vendor_name, org_code")
          .ilike("vendor_name", `%${prov}%`)
          .limit(120);
        if (!error && data) {
          const mapaPo: Record<string, { po_number: string; vendor_name: string; org_code: string }> = {};
          data.forEach((r: any) => {
            const p = String(r.po_number || "").trim().toUpperCase();
            if (!p) return;
            if (!mapaPo[p]) {
              mapaPo[p] = {
                po_number: p,
                vendor_name: String(r.vendor_name || "").trim(),
                org_code: String(r.org_code || "").trim(),
              };
            } else if (r.org_code && !mapaPo[p].org_code.includes(String(r.org_code))) {
              mapaPo[p].org_code = `${mapaPo[p].org_code}, ${String(r.org_code).trim()}`;
            }
          });
          setPosDelProveedor(Object.values(mapaPo));
        }
      } catch (e) {
        console.error("Error buscando POs por proveedor:", e);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [proveedorFiltro]);

  const abrirStockRealCodigo = async (codigoRaw: string) => {
    const code = codigoRaw.trim().toUpperCase();
    if (!code) return;
    setCodigoModal(code);
    setCargandoStockModal(true);
    setStockModalRows([]);
    try {
      const { data, error } = await supabase
        .from("stock_almacen")
        .select("*")
        .ilike("code", code)
        .limit(100);
      if (error) throw error;

      const mapeados: RegistroStockDetalle[] = (data || []).map((r: any) => ({
        code: String(r.code || code).trim().toUpperCase(),
        organization_code: String(r.organization_code || r.org_code || "Sin org").trim(),
        ubicacion: extraerUbicacion(r),
        cantidad_fisica: r.cantidad !== null && r.cantidad !== undefined ? parseNum(r.cantidad) : parseNum(r.quantity),
        cantidad_sistema: parseNum(r.quantity),
      }));
      setStockModalRows(mapeados);
    } catch (e) {
      toast.error("Error al consultar stock real: " + (e as Error).message);
    } finally {
      setCargandoStockModal(false);
    }
  };

  const listaPara = useMemo(() => parsearCorreos(configPo.correo_proveedor), [configPo.correo_proveedor]);
  const listaCc = useMemo(() => parsearCorreos(configPo.copias_correo), [configPo.copias_correo]);

  const agregarDestinatario = (campo: "correo_proveedor" | "copias_correo", valorRaw: string) => {
    const candidatos = parsearCorreos(valorRaw);
    if (candidatos.length === 0) {
      if (valorRaw.trim()) toast.error("Ingresa un correo valido");
      return;
    }
    setConfigPo(prev => {
      const actuales = parsearCorreos(prev[campo]);
      const combinados = Array.from(new Set([...actuales, ...candidatos]));
      return { ...prev, [campo]: combinados.join(", ") };
    });
    if (campo === "correo_proveedor") setNuevoCorreoPara("");
    else setNuevoCorreoCc("");
  };

  const quitarDestinatario = (campo: "correo_proveedor" | "copias_correo", correoAQuitar: string) => {
    setConfigPo(prev => {
      const restantes = parsearCorreos(prev[campo]).filter(c => c !== correoAQuitar);
      return { ...prev, [campo]: restantes.join(", ") };
    });
  };

  const cargarHistorial = async () => {
    try {
      const { data, error } = await supabase
        .from("consignacion_solicitudes")
        .select("*")
        .order("creado_en", { ascending: false })
        .limit(300);
      if (!error && data) {
        setHistorial(data);
      }
    } catch (e) {
      console.error("Error cargando historial consignacion:", e);
    }
  };

  const cargarOrdenesGuardadas = async () => {
    try {
      const { data, error } = await supabase
        .from("consignacion_ordenes")
        .select("*")
        .order("id", { ascending: true })
        .limit(300);
      if (!error && data) {
        setOrdenesGuardadas(data);
      }
    } catch (e) {
      console.error("Error cargando POs guardadas:", e);
    }
  };

  const cargarMotivosCompartidos = async () => {
    try {
      const { data, error } = await supabase
        .from("consignacion_motivos")
        .select("motivo")
        .order("id", { ascending: true });
      if (!error && data && data.length > 0) {
        const lista = data.map((m: any) => String(m.motivo || "").trim()).filter(Boolean);
        setMotivosCompartidos(Array.from(new Set(lista)));
      }
    } catch (e) {
      console.warn("Tabla consignacion_motivos aun no creada o sin registros:", e);
    }
  };

  const agregarMotivoCompartido = async () => {
    const limpio = nuevoMotivo.trim();
    if (!limpio) {
      toast.error("Escribe un motivo o detalle para guardarlo");
      return;
    }
    try {
      const { error } = await supabase.from("consignacion_motivos").upsert(
        [
          {
            motivo: limpio,
            user_id: usuarioId,
            creado_por: usuarioEmail,
          },
        ],
        { onConflict: "motivo" }
      );
      if (error) throw error;

      setMotivosCompartidos(prev => (prev.includes(limpio) ? prev : [...prev, limpio]));
      setConfigPo(prev => ({ ...prev, detalle_po: limpio }));
      setNuevoMotivo("");
      toast.success(`Motivo "${limpio}" guardado para todos`);
    } catch (e) {
      toast.error("No se pudo guardar el motivo: " + (e as Error).message);
    }
  };

  const construirFilasDesdeGin = (
    rowsPo: GinPoRow[],
    poOrigen: string,
    esComplementaria: boolean,
    orgFallback: string,
    mapaStock: Record<string, { sistema: number; fisico: number }>,
    mapaGuardado: Record<string, any>,
    acumuladoPorItem: Record<string, number>
  ): FilaConsignacion[] => {
    const consolidado: Record<string, FilaConsignacion> = {};
    rowsPo.forEach(r => {
      const code = (r.item_code || "").trim().toUpperCase();
      if (!code) return;
      const org = (r.org_code || orgFallback || "").trim().toUpperCase();
      const key = `${poOrigen}|${code}|${org}`;
      const cantPo = parseNum(r.quantity);
      const unitPrice = parseNum(r.unit_price);
      const cancelado = Boolean(r.req_cancell && String(r.req_cancell).trim().length > 0);

      if (!consolidado[key]) {
        const stockMatch = mapaStock[`${code}|${org}`] || mapaStock[code] || { sistema: 0, fisico: 0 };
        const saved = mapaGuardado[`${code}|${org}`];
        const minimo = saved ? parseNum(saved.stock_minimo) : 0;
        const maximo = saved ? parseNum(saved.stock_maximo) : 0;
        const inicialMax = Math.max(cantPo, saved ? parseNum(saved.cantidad_po) : 0);
        const yaDescontado = acumuladoPorItem[`${code}|${org}`] ?? acumuladoPorItem[code] ?? 0;
        const restante = Math.max(0, Number((inicialMax - yaDescontado).toFixed(4)));

        const sugerido =
          saved && saved.cantidad_a_solicitar !== null && saved.cantidad_a_solicitar !== undefined
            ? parseNum(saved.cantidad_a_solicitar)
            : maximo > stockMatch.fisico
              ? Math.min(restante || Number((maximo - stockMatch.fisico).toFixed(2)), Number((maximo - stockMatch.fisico).toFixed(2)))
              : 0;

        consolidado[key] = {
          key,
          po_origen: poOrigen,
          es_complementaria: esComplementaria,
          item_code: code,
          description: r.description || saved?.description || "",
          org_code: org,
          uom: r.po_units || saved?.uom || "",
          pocurr_code: r.pocurr_code || saved?.pocurr_code || "USD",
          unit_price: unitPrice > 0 ? unitPrice : parseNum(saved?.unit_price),
          cantidad_po: cantPo,
          cantidad_inicial_max: inicialMax,
          cantidad_restante: restante,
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
        consolidado[key].cantidad_inicial_max = Math.max(consolidado[key].cantidad_inicial_max, consolidado[key].cantidad_po);
        const yaDescontado = acumuladoPorItem[`${code}|${org}`] ?? acumuladoPorItem[code] ?? 0;
        consolidado[key].cantidad_restante = Math.max(
          0,
          Number((consolidado[key].cantidad_inicial_max - yaDescontado).toFixed(4))
        );
        if (unitPrice > 0) consolidado[key].unit_price = unitPrice;
        if (cancelado) consolidado[key].req_cancelado = true;
      }
    });

    return Object.values(consolidado).sort((a, b) => a.item_code.localeCompare(b.item_code));
  };

  const cargarOrdenCompra = async (poOverride?: string, silencioso = false, abrirPantalla = true) => {
    const poLimpia = (poOverride ?? poInput).trim().toUpperCase();
    if (!poLimpia) {
      toast.error("Ingresa un numero de orden de compra (PO)");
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

      const [{ data: ordenGuardada }, { data: histPo }] = await Promise.all([
        supabase.from("consignacion_ordenes").select("*").eq("po_number", poLimpia).maybeSingle(),
        supabase
          .from("consignacion_solicitudes")
          .select("item_code, org_code, cantidad_solicitada, creado_en")
          .ilike("po_number", poLimpia)
          .order("creado_en", { ascending: true }),
      ]);

      const posCompGuardadas = ordenGuardada?.pos_complementarias
        ? String(ordenGuardada.pos_complementarias)
            .split(",")
            .map((s: string) => s.trim().toUpperCase())
            .filter(Boolean)
        : [];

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
            pos_complementarias: posCompGuardadas.join(", "),
            monto_extra_po: Number(ordenGuardada.monto_extra_po) || 0,
            detalle_po: ordenGuardada.detalle_po || "",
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
            detalle_po: "",
          };

      setConfigPo(configInicial);
      setPoActiva(poLimpia);

      const compRowsMap: Record<string, GinPoRow[]> = {};
      if (posCompGuardadas.length > 0) {
        const { data: compData } = await supabase
          .from("gin_po_index")
          .select("*")
          .in("po_number", posCompGuardadas)
          .order("id", { ascending: true });
        (compData || []).forEach((cr: any) => {
          const p = String(cr.po_number || "").trim().toUpperCase();
          if (!compRowsMap[p]) compRowsMap[p] = [];
          compRowsMap[p].push(cr as GinPoRow);
        });
      }

      const todasFilasGin = [...rowsPo, ...Object.values(compRowsMap).flat()];
      const codigosUnicos = Array.from(
        new Set(todasFilasGin.map(r => (r.item_code || "").trim().toUpperCase()).filter(Boolean))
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

      const acumuladoPorItem: Record<string, number> = {};
      (histPo || []).forEach((h: any) => {
        const c = String(h.item_code || "").trim().toUpperCase();
        const org = String(h.org_code || orgPrincipal || "").trim().toUpperCase();
        const k = `${c}|${org}`;
        const cant = parseNum(h.cantidad_solicitada);
        if (c && cant > 0) {
          acumuladoPorItem[k] = Number(((acumuladoPorItem[k] || 0) + cant).toFixed(4));
          acumuladoPorItem[c] = Number(((acumuladoPorItem[c] || 0) + cant).toFixed(4));
        }
      });

      const principalFilas = construirFilasDesdeGin(
        rowsPo,
        poLimpia,
        false,
        orgPrincipal,
        mapaStock,
        mapaGuardado,
        acumuladoPorItem
      );

      const complementariasFilas = posCompGuardadas.flatMap(poComp =>
        construirFilasDesdeGin(
          compRowsMap[poComp] || [],
          poComp,
          true,
          orgPrincipal,
          mapaStock,
          mapaGuardado,
          acumuladoPorItem
        )
      );

      const listaFinal = [...principalFilas, ...complementariasFilas];
      setFilas(listaFinal);
      if (abrirPantalla) setPantallaAbierta(true);
      if (!silencioso) {
        toast.success(`PO ${poLimpia}: ${listaFinal.length} material(es) cargados`);
      }
    } catch (e) {
      if (!silencioso) toast.error("Error al consultar PO: " + (e as Error).message);
    } finally {
      if (!silencioso) setLoading(false);
    }
  };

  const agregarPoComplementaria = async () => {
    const poComp = nuevaPoComplementaria.trim().toUpperCase();
    if (!poComp) {
      toast.error("Indica el numero de PO complementaria");
      return;
    }
    if (poComp === poActiva) {
      toast.error("La PO complementaria debe ser distinta a la PO principal");
      return;
    }
    const listaActual = configPo.pos_complementarias
      ? configPo.pos_complementarias.split(",").map(s => s.trim().toUpperCase()).filter(Boolean)
      : [];
    if (listaActual.includes(poComp)) {
      toast.info(`La PO complementaria ${poComp} ya esta agregada`);
      return;
    }

    setCargandoComplementaria(true);
    try {
      const { data: compRows, error } = await supabase
        .from("gin_po_index")
        .select("*")
        .ilike("po_number", poComp)
        .order("id", { ascending: true });
      if (error) throw error;

      const rowsComp = (compRows || []) as GinPoRow[];
      if (rowsComp.length === 0) {
        toast.error(`No se encontraron items para la PO complementaria ${poComp} en gin_po_index`);
        return;
      }

      const codigosComp = Array.from(
        new Set(rowsComp.map(r => (r.item_code || "").trim().toUpperCase()).filter(Boolean))
      );
      const { data: stockRows } =
        codigosComp.length > 0
          ? await supabase.from("stock_almacen").select("code, quantity, cantidad, organization_code").in("code", codigosComp)
          : { data: [] as any[] };

      const mapaStock: Record<string, { sistema: number; fisico: number }> = {};
      (stockRows || []).forEach((s: any) => {
        const c = String(s.code || "").trim().toUpperCase();
        const org = String(s.organization_code || "").trim().toUpperCase();
        if (!mapaStock[`${c}|${org}`]) mapaStock[`${c}|${org}`] = { sistema: 0, fisico: 0 };
        mapaStock[`${c}|${org}`].sistema += parseNum(s.quantity);
        if (s.cantidad !== null && s.cantidad !== undefined) {
          mapaStock[`${c}|${org}`].fisico += parseNum(s.cantidad);
        }
        if (!mapaStock[c]) mapaStock[c] = { sistema: 0, fisico: 0 };
        mapaStock[c].sistema += parseNum(s.quantity);
        if (s.cantidad !== null && s.cantidad !== undefined) {
          mapaStock[c].fisico += parseNum(s.cantidad);
        }
      });

      const nuevasFilasComp = construirFilasDesdeGin(
        rowsComp,
        poComp,
        true,
        configPo.org_code,
        mapaStock,
        {},
        {}
      );

      const extraCantComp = nuevasFilasComp.reduce((acc, f) => acc + f.cantidad_inicial_max, 0);
      const nuevaLista = [...listaActual, poComp];

      setConfigPo(prev => ({
        ...prev,
        pos_complementarias: nuevaLista.join(", "),
        monto_extra_po: Number((prev.monto_extra_po + extraCantComp).toFixed(4)),
      }));
      setFilas(prev => [...prev, ...nuevasFilasComp]);
      setNuevaPoComplementaria("");
      toast.success(`PO complementaria ${poComp} agregada con ${nuevasFilasComp.length} item(s)`);
    } catch (e) {
      toast.error("Error al consultar PO complementaria: " + (e as Error).message);
    } finally {
      setCargandoComplementaria(false);
    }
  };

  const actualizarFila = (key: string, cambios: Partial<FilaConsignacion>) => {
    setFilas(prev =>
      prev.map(f => {
        if (f.key !== key) return f;
        const next = { ...f, ...cambios };
        if ("stock_minimo" in cambios || "stock_maximo" in cambios) {
          if (next.stock_maximo > 0 && next.stock_fisico <= next.stock_minimo) {
            const diffMax = Math.max(0, Number((next.stock_maximo - next.stock_fisico).toFixed(2)));
            next.cantidad_a_solicitar = f.cantidad_restante > 0 ? Math.min(diffMax, f.cantidad_restante) : diffMax;
            if (next.cantidad_a_solicitar > 0) next.seleccionado = true;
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
            correo_proveedor: parsearCorreos(configPo.correo_proveedor).join(", "),
            copias_correo: parsearCorreos(configPo.copias_correo).join(", "),
            dias_entrega: Number(configPo.dias_entrega) || 0,
            tipo_proveedor: configPo.tipo_proveedor,
            pos_complementarias: configPo.pos_complementarias,
            monto_extra_po: Number(configPo.monto_extra_po) || 0,
            detalle_po: configPo.detalle_po.trim(),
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
          po_number: f.po_origen || poActiva,
          item_code: f.item_code,
          description: f.description,
          org_code: f.org_code,
          uom: f.uom,
          pocurr_code: f.pocurr_code,
          unit_price: f.unit_price,
          cantidad_po: f.cantidad_inicial_max,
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

      await cargarOrdenesGuardadas();
      if (mostrarToast) toast.success(`PO ${poActiva} guardada con su detalle y configuracion`);
      onDataChanged?.();
      return true;
    } catch (e) {
      toast.error("Error al guardar: " + (e as Error).message);
      return false;
    } finally {
      setGuardando(false);
    }
  };

  const itemsSeleccionados = useMemo(
    () => filas.filter(f => f.seleccionado && f.cantidad_a_solicitar > 0),
    [filas]
  );

  const analisisFechas = useMemo(() => {
    const fechasRaw = itemsSeleccionados
      .map(i => (i.fecha_entrega_acordada || "").trim())
      .filter(Boolean);
    const unicas = Array.from(new Set(fechasRaw));
    const hayVariasFechas = unicas.length > 1;
    const fechaUnica = unicas.length === 1 ? unicas[0] : (fechasRaw[0] || "");
    const fechaPredominante =
      unicas.length > 0
        ? unicas
            .map(f => ({
              fecha: f,
              conteo: fechasRaw.filter(x => x === f).length,
            }))
            .sort((a, b) => b.conteo - a.conteo)[0].fecha
        : "";

    return {
      unicas,
      hayVariasFechas,
      fechaUnica,
      fechaPredominante,
    };
  }, [itemsSeleccionados]);

  const gruposCorreo = useMemo(() => {
    const mapa: Record<string, { po: string; es_complementaria: boolean; items: FilaConsignacion[] }> = {};
    itemsSeleccionados.forEach(item => {
      const p = item.po_origen || poActiva;
      if (!mapa[p]) {
        mapa[p] = { po: p, es_complementaria: item.es_complementaria, items: [] };
      }
      mapa[p].items.push(item);
    });
    return Object.values(mapa);
  }, [itemsSeleccionados, poActiva]);

  const enviarPedidoPorCorreo = async () => {
    if (!poActiva) return;
    if (itemsSeleccionados.length === 0) {
      toast.error("Selecciona al menos un material con cantidad a solicitar mayor a 0");
      return;
    }
    const destinatariosPara = parsearCorreos(
      configPo.correo_proveedor + (nuevoCorreoPara.trim() ? `, ${nuevoCorreoPara.trim()}` : "")
    );
    if (destinatariosPara.length === 0) {
      toast.error("Captura al menos un correo en Para antes de enviar el pedido");
      return;
    }

    const okGuardado = await guardarConfiguracionYFilas(false);
    if (!okGuardado) return;

    setEnviandoCorreo(true);
    try {
      const fechaReferenciaIso = analisisFechas.hayVariasFechas
        ? analisisFechas.fechaPredominante
        : analisisFechas.fechaUnica;
      const fechaReferenciaFmt = fechaReferenciaIso ? formatearFechaCorta(fechaReferenciaIso) : "";

      const registrosHistorial = itemsSeleccionados.map(f => ({
        po_number: f.po_origen || poActiva,
        vendor_name: configPo.vendor_name,
        correo_proveedor: destinatariosPara.join(", "),
        copias_correo: listaCc.join(", "),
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
        fecha_entrega_acordada: f.fecha_entrega_acordada || fechaReferenciaIso || null,
        fecha_reprogramada: f.fecha_reprogramada || null,
        motivo_no_entrega: f.motivo_no_entrega || null,
        estado_entrega: f.fecha_reprogramada ? "REPROGRAMADO" : "SOLICITADO",
        user_id: usuarioId,
        solicitado_por: usuarioEmail,
      }));

      const { error } = await supabase.from("consignacion_solicitudes").insert(registrosHistorial);
      if (error) throw error;

      const posEnAsunto = gruposCorreo.map(g => g.po).join(", ");
      const asunto = `Solicitud de material // ${posEnAsunto || poActiva}`;

      const bloquesOcTexto = gruposCorreo
        .map(g => {
          const tituloOc = g.es_complementaria ? `OC ${g.po} (Complementaria)` : `OC ${g.po}`;
          const lineas = g.items.map(it => {
            const desc = it.description || it.item_code;
            const cantTexto = `${it.cantidad_a_solicitar} ${it.uom || "pzas"}`;
            const fechaItemIso = (it.fecha_entrega_acordada || "").trim();
            const fechaItemFmt = fechaItemIso ? formatearFechaCorta(fechaItemIso) : "";

            if (analisisFechas.hayVariasFechas && fechaItemFmt && fechaItemIso !== fechaReferenciaIso) {
              return `  * ${desc}... ${cantTexto} [FECHA DISTINTA: ${fechaItemFmt}]`;
            }
            return `  * ${desc}... ${cantTexto}`;
          });
          return `${tituloOc}\n${lineas.join("\n")}`;
        })
        .join("\n\n");

      const lineaEntrega = fechaReferenciaFmt
        ? `Favor de entregar el material de ser posible, el ${fechaReferenciaFmt} en el transcurso del día antes de las 4 pm.`
        : "Favor de entregar el material de ser posible, en el transcurso del día antes de las 4 pm.";

      const notaFechasDistintas = analisisFechas.hayVariasFechas
        ? `\nNOTA: Existen fechas de entrega distintas entre los materiales solicitados (${analisisFechas.unicas.map(formatearFechaCorta).join(" / ")}). Los items con fecha distinta aparecen marcados con [FECHA DISTINTA].`
        : "";

      const cuerpoCorreo = [
        "Buen día!",
        "",
        "Favor de surtir lo siguiente:",
        bloquesOcTexto,
        "",
        lineaEntrega,
        notaFechasDistintas,
        "",
        "Saludos!!",
      ]
        .filter(line => line !== "")
        .join("\n");

      const cuerpoHtml = [
        "<p>Buen día!</p>",
        "<p>Favor de surtir lo siguiente:</p>",
        ...gruposCorreo.map(g => {
          const tituloOc = g.es_complementaria ? `OC ${g.po} (Complementaria)` : `OC ${g.po}`;
          const lis = g.items
            .map(it => {
              const desc = it.description || it.item_code;
              const cantTexto = `${it.cantidad_a_solicitar} ${it.uom || "pzas"}`;
              const fechaItemIso = (it.fecha_entrega_acordada || "").trim();
              const fechaItemFmt = fechaItemIso ? formatearFechaCorta(fechaItemIso) : "";
              if (analisisFechas.hayVariasFechas && fechaItemFmt && fechaItemIso !== fechaReferenciaIso) {
                return `<li>${desc}... ${cantTexto} <strong style="color:#dc2626;background:#fee2e2;padding:1px 6px;border-radius:4px;">[Fecha distinta: ${fechaItemFmt}]</strong></li>`;
              }
              return `<li>${desc}... ${cantTexto}</li>`;
            })
            .join("");
          return `<div><strong>${tituloOc}</strong><ul style="margin-top:4px;margin-bottom:10px;">${lis}</ul></div>`;
        }),
        `<p>${lineaEntrega}</p>`,
        analisisFechas.hayVariasFechas
          ? `<p style="color:#dc2626;font-weight:bold;">Nota: Se detectaron fechas distintas en los materiales (${analisisFechas.unicas.map(formatearFechaCorta).join(" y ")}). Revise los marcados en rojo.</p>`
          : "",
        "<p>Saludos!!</p>",
      ]
        .filter(Boolean)
        .join("");

      const respGas = await fetch(GAS_CORREO_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "enviarCorreoConsignacion",
          to: destinatariosPara.join(", "),
          cc: listaCc.join(", "),
          po_number: poActiva,
          vendor_name: configPo.vendor_name,
          solicitado_por: usuarioEmail,
          fecha_entrega_texto: lineaEntrega,
          grupos_po: gruposCorreo.map(g => ({
            po: g.po,
            es_complementaria: g.es_complementaria,
            items: g.items.map(i => ({
              item_code: i.item_code,
              description: i.description,
              cantidad_a_solicitar: i.cantidad_a_solicitar,
              uom: i.uom,
              fecha_entrega: i.fecha_entrega_acordada || "",
            })),
          })),
          items: itemsSeleccionados.map(i => ({
            item_code: i.item_code,
            description: i.description,
            cantidad_a_solicitar: i.cantidad_a_solicitar,
            uom: i.uom,
            fecha_entrega: i.fecha_entrega_acordada || "",
          })),
          subject: asunto,
          body: cuerpoCorreo,
          htmlBody: cuerpoHtml,
        }),
      });

      const textoGas = await respGas.text();
      let resGasJson: any = null;
      try {
        resGasJson = JSON.parse(textoGas);
      } catch {
        resGasJson = { success: respGas.ok };
      }

      if (!respGas.ok || (resGasJson && resGasJson.success === false)) {
        throw new Error(resGasJson?.message || "El servicio GAS no confirmo el envio");
      }

      await Promise.all([cargarHistorial(), cargarOrdenesGuardadas(), cargarOrdenCompra(poActiva, true, false)]);
      onDataChanged?.();
      toast.success(`Pedido enviado en automatico a ${destinatariosPara.length} destinatario(s)`);
    } catch (e) {
      toast.error("Error al enviar correo / registrar solicitud: " + (e as Error).message);
    } finally {
      setEnviandoCorreo(false);
    }
  };

  return (
    <div className="space-y-4 w-full max-w-full overflow-x-hidden">
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-800">Material de Consignacion por Orden de Compra</h2>
            <p className="text-xs text-slate-500">Filtra por proveedor o PO, revisa stock real por codigo y envia el correo en automatico.</p>
          </div>
          <div className="flex items-center gap-2 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setMostrarHistorial(prev => !prev)}
              className="px-4 py-2 bg-slate-800 text-white rounded-lg text-xs font-bold hover:bg-slate-700 flex items-center gap-2"
            >
              <History className="w-4 h-4"/>
              {mostrarHistorial ? "Ocultar Historial" : `Historial (${historial.length})`}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <input
            type="text"
            value={proveedorFiltro}
            onChange={e => setProveedorFiltro(e.target.value)}
            placeholder="Filtrar por proveedor (ej. FERREDOS, CAIN)..."
            className="border border-slate-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500"
          />

          <div className="flex flex-col sm:flex-row gap-2 min-w-0">
            <input
              type="text"
              value={poInput}
              onChange={e => setPoInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter") void cargarOrdenCompra(undefined, false, true);
              }}
              placeholder="N.° de PO..."
              className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm uppercase outline-none focus:border-blue-500 font-semibold"
            />
            <button
              type="button"
              onClick={() => void cargarOrdenCompra(undefined, false, true)}
              disabled={loading}
              className="px-5 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Search className="w-4 h-4"/>
              {loading ? "Abriendo..." : "Cargar PO"}
            </button>
          </div>
        </div>

        {posDelProveedor.length > 0 && (
          <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-2.5 space-y-1.5">
            <div className="text-[11px] font-bold text-indigo-950">
              POs encontradas para "{proveedorFiltro}" ({posDelProveedor.length}) — haz clic para abrir:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {posDelProveedor.map(pItem => (
                <button
                  key={pItem.po_number}
                  type="button"
                  onClick={() => {
                    setPoInput(pItem.po_number);
                    void cargarOrdenCompra(pItem.po_number, false, true);
                  }}
                  className="px-2.5 py-1 bg-white hover:bg-indigo-600 hover:text-white border border-indigo-300 rounded-lg text-xs font-mono font-bold text-indigo-900 transition"
                >
                  {pItem.po_number} {pItem.org_code ? `(${pItem.org_code})` : ""}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {mostrarHistorial && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-800">Historial de Pedidos Solicitados</h3>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-800 text-white sticky top-0">
                <tr>
                  <th className="p-2">Fecha</th>
                  <th className="p-2">PO</th>
                  <th className="p-2">Proveedor</th>
                  <th className="p-2">Codigo</th>
                  <th className="p-2">Descripcion</th>
                  <th className="p-2 text-right">Solicitado</th>
                  <th className="p-2">Entrega</th>
                  <th className="p-2">Reprogramacion</th>
                  <th className="p-2">Motivo no entrega</th>
                  <th className="p-2">Solicito</th>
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
                    <td colSpan={10} className="p-6 text-center text-slate-400">Aun no hay solicitudes registradas.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL DE STOCK REAL POR CODIGO */}
      {codigoModal && (
        <div className="fixed inset-0 z-[60] bg-slate-900/75 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-2xl w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <span className="text-[11px] font-bold uppercase text-blue-600">Stock Real en Inventario</span>
                <h3 className="text-lg font-mono font-extrabold text-slate-800">{codigoModal}</h3>
              </div>
              <button
                type="button"
                onClick={() => setCodigoModal(null)}
                className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4"/>
              </button>
            </div>

            {cargandoStockModal ? (
              <div className="py-8 text-center text-xs text-slate-500">Consultando organizacion y ubicacion en stock_almacen...</div>
            ) : (
              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-800 text-white">
                    <tr>
                      <th className="p-2.5">Organizacion</th>
                      <th className="p-2.5">Ubicacion</th>
                      <th className="p-2.5 text-right">Stock Fisico</th>
                      <th className="p-2.5 text-right">Stock Sistema</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stockModalRows.map((sr, idx) => (
                      <tr key={`${sr.code}-${sr.organization_code}-${sr.ubicacion}-${idx}`} className="hover:bg-blue-50/50">
                        <td className="p-2.5 font-bold text-slate-800">
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="w-3.5 h-3.5 text-blue-600"/>
                            {sr.organization_code}
                          </span>
                        </td>
                        <td className="p-2.5 font-semibold text-indigo-800">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-indigo-600"/>
                            {sr.ubicacion}
                          </span>
                        </td>
                        <td className="p-2.5 text-right font-extrabold text-emerald-700">{sr.cantidad_fisica}</td>
                        <td className="p-2.5 text-right font-semibold text-slate-600">{sr.cantidad_sistema}</td>
                      </tr>
                    ))}
                    {stockModalRows.length === 0 && (
                      <tr>
                        <td colSpan={4} className="p-6 text-center text-slate-400">
                          No hay registros en stock_almacen para este codigo.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PANTALLA APARTE EDITABLE DE LA PO */}
      {pantallaAbierta && poActiva && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs overflow-y-auto p-3 md:p-6">
          <div className="max-w-7xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-2xl p-4 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 sticky top-0 bg-white z-10">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="bg-blue-600 text-white font-mono font-bold text-sm px-3 py-1 rounded-lg">
                  PO Principal: {poActiva}
                </span>
                <span className="text-base font-extrabold text-slate-800">
                  {configPo.vendor_name}
                </span>
                {configPo.org_code && (
                  <span className="bg-slate-100 text-slate-700 text-xs font-bold px-2.5 py-1 rounded">
                    Org: {configPo.org_code}
                  </span>
                )}
                {configPo.pos_complementarias && (
                  <span className="bg-indigo-100 text-indigo-800 text-xs font-bold px-2.5 py-1 rounded">
                    Complementarias: {configPo.pos_complementarias}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void guardarConfiguracionYFilas(true)}
                  disabled={guardando || enviandoCorreo}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-slate-300"
                >
                  <Save className="w-4 h-4"/>
                  {guardando ? "Guardando..." : "Guardar Avance"}
                </button>
                <button
                  type="button"
                  onClick={() => void enviarPedidoPorCorreo()}
                  disabled={guardando || enviandoCorreo || itemsSeleccionados.length === 0}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 shadow"
                >
                  <Mail className="w-4 h-4"/>
                  {enviandoCorreo ? "Enviando..." : `Enviar Correo (${itemsSeleccionados.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setPantallaAbierta(false)}
                  className="p-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg"
                  title="Cerrar pantalla de PO"
                >
                  <X className="w-4 h-4"/>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Correos del Proveedor (Para) — agrega los que necesites
                </label>
                <div className="flex flex-wrap gap-1.5 min-h-[28px]">
                  {listaPara.map(mail => (
                    <span
                      key={mail}
                      className="inline-flex items-center gap-1 bg-blue-100 text-blue-900 text-xs font-semibold px-2 py-0.5 rounded-full"
                    >
                      {mail}
                      <button
                        type="button"
                        onClick={() => quitarDestinatario("correo_proveedor", mail)}
                        className="hover:text-rose-700"
                        title="Quitar correo"
                      >
                        <X className="w-3 h-3"/>
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={nuevoCorreoPara}
                    onChange={e => setNuevoCorreoPara(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === "Enter" || e.key === ",") {
                        e.preventDefault();
                        agregarDestinatario("correo_proveedor", nuevoCorreoPara);
                      }
                    }}
                    placeholder="Agregar correo (Enter o coma)..."
                    className="flex-1 border border-slate-300 bg-white rounded-lg px-3 py-1.5 text-sm outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => agregarDestinatario("correo_proveedor", nuevoCorreoPara)}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold"
                  >
                    + Agregar
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Copias de Correo (CC) — agrega los que necesites
                </label>
                <div className="flex flex-wrap gap-1.5 min-h-[28px]">
                  {listaCc.map(mail => (
                    <span
                      key={mail}
                      className="inline-flex items-center gap-1 bg-indigo-100 text-indigo-900 text-xs font-semibold px-2 py-0.5 rounded-full"
                    >
                      {mail}
                      <button
                        type="button"
                        onClick={() => quitarDestinatario("copias_correo", mail)}
                        className="hover:text-rose-700"
                        title="Quitar copia"
                      >
                        <X className="w-3 h-3"/>
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={nuevoCorreoCc}
                    onChange={e => setNuevoCorreoCc(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === "Enter" || e.key === ",") {
                        e.preventDefault();
                        agregarDestinatario("copias_correo", nuevoCorreoCc);
                      }
                    }}
                    placeholder="Agregar copia CC (Enter o coma)..."
                    className="flex-1 border border-slate-300 bg-white rounded-lg px-3 py-1.5 text-sm outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => agregarDestinatario("copias_correo", nuevoCorreoCc)}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold"
                  >
                    + Agregar
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Tiempo Promedio Entrega (Dias)</label>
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
                  <option value="FORANEO">FORANEO</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Detalle / Motivo PO</label>
                <select
                  value={configPo.detalle_po}
                  onChange={e => setConfigPo(prev => ({ ...prev, detalle_po: e.target.value }))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white outline-none focus:border-blue-500"
                >
                  <option value="">Sin detalle / Normal</option>
                  {motivosCompartidos.map(m => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 flex flex-col sm:flex-row items-stretch sm:items-end gap-2">
                <div className="flex-1">
                  <label className="block text-[11px] font-bold text-amber-950 mb-1">Agregar Nuevo Motivo / Detalle (Compartido para todos)</label>
                  <input
                    type="text"
                    value={nuevoMotivo}
                    onChange={e => setNuevoMotivo(e.target.value)}
                    placeholder="Ej. Problemas de pago"
                    className="w-full border border-amber-300 bg-white rounded-lg px-3 py-1.5 text-sm outline-none focus:border-amber-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void agregarMotivoCompartido()}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4"/>
                  Guardar Motivo
                </button>
              </div>

              <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3 flex flex-col sm:flex-row items-stretch sm:items-end gap-2">
                <div className="flex-1">
                  <label className="block text-[11px] font-bold text-indigo-900 mb-1">Agregar PO / OC Complementaria (trae sus items de gin_po_index)</label>
                  <input
                    type="text"
                    value={nuevaPoComplementaria}
                    onChange={e => setNuevaPoComplementaria(e.target.value)}
                    placeholder="Ej. 414260012"
                    className="w-full border border-indigo-300 bg-white rounded-lg px-3 py-1.5 text-sm uppercase outline-none focus:border-indigo-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void agregarPoComplementaria()}
                  disabled={cargandoComplementaria}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Layers className="w-4 h-4"/>
                  {cargandoComplementaria ? "Buscando..." : "Agregar PO Comp."}
                </button>
              </div>
            </div>

            {configPo.pos_complementarias && (
              <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 space-y-2">
                <div className="text-xs font-bold text-indigo-950">
                  POs Complementarias Vinculadas: {configPo.pos_complementarias}
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  {configPo.pos_complementarias
                    .split(",")
                    .map(s => s.trim().toUpperCase())
                    .filter(Boolean)
                    .map(poComp => {
                      const itemsComp = filas.filter(f => f.po_origen === poComp);
                      return (
                        <div key={poComp} className="bg-white border border-indigo-200 rounded-lg px-3 py-2">
                          <div className="font-mono font-bold text-indigo-700">
                            OC {poComp} ({itemsComp.length} item(s))
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            {itemsComp.map(ic => `${ic.item_code} (${ic.cantidad_po} ${ic.uom || "pzas"})`).join(", ") || "Sin items"}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-[1440px] w-full text-xs text-left">
                  <thead className="bg-slate-800 text-white">
                    <tr>
                      <th className="p-2 text-center w-10">Pedir</th>
                      <th className="p-2">PO / OC</th>
                      <th className="p-2">Codigo</th>
                      <th className="p-2">Descripcion</th>
                      <th className="p-2">Org</th>
                      <th className="p-2 text-right">Stock Fisico</th>
                      <th className="p-2 text-right w-24">Minimo</th>
                      <th className="p-2 text-right w-24">Maximo</th>
                      <th className="p-2 text-right w-28">A Solicitar</th>
                      <th className="p-2 w-36">Fecha Entrega</th>
                      <th className="p-2 w-36">Reprogramacion</th>
                      <th className="p-2 min-w-[200px]">Motivo No Entrega</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filas.map(f => {
                      const esFechaDistinta =
                        f.seleccionado &&
                        analisisFechas.hayVariasFechas &&
                        f.fecha_entrega_acordada &&
                        f.fecha_entrega_acordada !== analisisFechas.fechaPredominante;

                      return (
                        <tr
                          key={f.key}
                          className={`hover:bg-blue-50/50 ${
                            esFechaDistinta
                              ? "bg-rose-50/80"
                              : f.seleccionado
                                ? "bg-emerald-50/30"
                                : ""
                          }`}
                        >
                          <td className="p-2 text-center">
                            <input
                              type="checkbox"
                              checked={f.seleccionado}
                              onChange={e => actualizarFila(f.key, { seleccionado: e.target.checked })}
                              className="w-4 h-4 cursor-pointer"
                            />
                          </td>
                          <td className="p-2 font-mono whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${f.es_complementaria ? "bg-indigo-100 text-indigo-800" : "bg-blue-100 text-blue-800"}`}>
                              {f.po_origen} {f.es_complementaria ? "(Comp.)" : ""}
                            </span>
                          </td>
                          <td className="p-2 font-mono font-bold whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => void abrirStockRealCodigo(f.item_code)}
                              className="text-blue-700 hover:underline text-left"
                              title="Ver organizacion y ubicacion en stock real"
                            >
                              {f.item_code}
                            </button>
                            {f.req_cancelado && (
                              <span className="block bg-rose-100 text-rose-700 text-[10px] px-1.5 py-0.5 rounded mt-0.5 w-fit">
                                Req Cancelada
                              </span>
                            )}
                          </td>
                          <td className="p-2 text-slate-700 max-w-[260px]">
                            <div className="line-clamp-2">{f.description}</div>
                            <div className="text-[10px] text-slate-400">
                              PO: {f.cantidad_po} {f.uom} | Sist: {f.stock_sistema}
                            </div>
                          </td>
                          <td className="p-2 font-semibold text-slate-600">{f.org_code || "—"}</td>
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
                              className={`w-full rounded px-1.5 py-1 text-xs ${
                                esFechaDistinta
                                  ? "border-2 border-rose-600 bg-rose-100 text-rose-900 font-bold"
                                  : "border border-slate-300"
                              }`}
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
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {analisisFechas.hayVariasFechas && (
                <div className="bg-rose-50 border-t border-rose-200 px-4 py-2.5 text-xs font-bold text-rose-700">
                  Atencion: hay fechas distintas entre los materiales seleccionados ({analisisFechas.unicas.map(formatearFechaCorta).join(" / ")}). Los items con fecha diferente aparecen remarcados en rojo y se indicaran en el correo.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-blue-600"/>
            <h3 className="text-sm font-bold text-slate-800">
              POs Guardadas ({ordenesGuardadas.length}) — Registro continuo hacia abajo
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">Clic en una PO para abrirla en pantalla aparte</span>
        </div>

        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-800 text-white sticky top-0">
              <tr>
                <th className="p-2">PO</th>
                <th className="p-2">Proveedor</th>
                <th className="p-2 text-right">Tiempo Prom. Entrega</th>
                <th className="p-2">Tipo</th>
                <th className="p-2">Detalle / Motivo</th>
                <th className="p-2">Actualizado por</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ordenesGuardadas.map(o => (
                <tr key={o.id || o.po_number} className="hover:bg-blue-50/50">
                  <td className="p-2 font-mono font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setPoInput(o.po_number);
                        void cargarOrdenCompra(o.po_number, false, true);
                      }}
                      className="text-blue-700 hover:underline"
                    >
                      {o.po_number}
                    </button>
                  </td>
                  <td className="p-2 font-semibold text-slate-800">{o.vendor_name || "—"}</td>
                  <td className="p-2 text-right font-bold text-slate-700">
                    {Number(o.dias_entrega) || 0} dia(s)
                  </td>
                  <td className="p-2">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${o.tipo_proveedor === "FORANEO" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                      {o.tipo_proveedor || "LOCAL"}
                    </span>
                  </td>
                  <td className="p-2 font-semibold text-rose-700">
                    {o.detalle_po || <span className="text-slate-400 font-normal">Sin detalle</span>}
                  </td>
                  <td className="p-2 text-slate-500">
                    {o.actualizado_por ? String(o.actualizado_por).split("@")[0] : "—"}
                  </td>
                </tr>
              ))}
              {ordenesGuardadas.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-400">
                    Aun no hay POs guardadas. Al guardar o enviar una PO se agregara aqui.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}