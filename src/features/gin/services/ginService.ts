import { supabase } from "@/lib/supabase";

export interface GinItemSeleccionado {
  ITEM_CODE: string;
  DESCRIPTION: string;
  QUANTITY: string;
  UBICACION: string;
  COMENTARIOS: string;
}

export interface GinArchivoLink {
  name: string;
  url: string;
}

export interface GinPendienteRow {
  id: number;
  pen: string;
  fecha_inicio: string;
  factura: string;
  proveedor: string | null;
  po: string | null;
  codigo: string | null;
  descripcion_material: string | null;
  cantidad: number;
  unidad: string | null;
  ubicacion: string | null;
  comentarios_especificos: string | null;
  motivo: string;
  fecha_factura: string | null;
  estatus: "Pendiente" | "Cerrado";
  comprador_uid: string | null;
  comprador_nombre: string;
  comprador_email: string | null;
  comentarios_almacen: string | null;
  foto_factura_urls: GinArchivoLink[];
  imagen_material_urls: GinArchivoLink[];
  elaborado_por_uid: string | null;
  elaborado_por_nombre: string;
  gins: string | null;
  comentarios_comprador: string | null;
  fecha_cierre: string | null;
  org_code: string | null;
  creado_en: string;
}

export interface GinPendienteAgrupado {
  pen: string;
  fecha_inicio: string;
  factura: string;
  proveedor: string;
  po: string;
  unidad: string;
  motivo: string;
  fecha_factura: string | null;
  estatus: "Pendiente" | "Cerrado";
  comprador_uid: string | null;
  comprador_nombre: string;
  comprador_email: string | null;
  comentarios_almacen: string;
  foto_factura_urls: GinArchivoLink[];
  imagen_material_urls: GinArchivoLink[];
  elaborado_por_nombre: string;
  gins: string | null;
  comentarios_comprador: string | null;
  fecha_cierre: string | null;
  partidas: {
    id: number;
    codigo: string;
    descripcion_material: string;
    cantidad: number;
    ubicacion: string;
    comentarios_especificos: string;
  }[];
}

export interface GinMotivoConfig {
  id: number;
  motivo: string;
  expeditor_nombre: string | null;
  expeditor_email: string | null;
  almacen_emails: string | null;
  gerente_almacen_emails: string | null;
}

export function normalizarTextoGin(txt: string): string {
  return (txt || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Empata el nombre de comprador que viene en la PO (ej. "ESCAMILLA, XIMENA" o "Ximena Escamilla")
 * contra la lista de usuarios con rol 'comprador' de Firebase.
 */
export function empataCompradorPorNombre<T extends { uid: string; nombre: string }>(
  buyerNamePO: string,
  compradores: T[]
): T | null {
  const normPO = normalizarTextoGin(buyerNamePO);
  if (!normPO) return null;

  // 1. Coincidencia exacta normalizada
  const exacto = compradores.find((c) => normalizarTextoGin(c.nombre) === normPO);
  if (exacto) return exacto;

  // 2. Coincidencia por conjunto de palabras (maneja "APELLIDO, NOMBRE" vs "NOMBRE APELLIDO")
  const tokensPO = normPO.split(" ").filter((t) => t.length >= 2);
  if (tokensPO.length === 0) return null;

  let mejorMatch: T | null = null;
  let mejorScore = 0;

  for (const comp of compradores) {
    const tokensComp = normalizarTextoGin(comp.nombre).split(" ").filter((t) => t.length >= 2);
    const coincidencias = tokensPO.filter((t) => tokensComp.includes(t)).length;
    if (coincidencias >= 2 && coincidencias > mejorScore) {
      mejorScore = coincidencias;
      mejorMatch = comp;
    } else if (tokensPO.length === 1 && tokensComp.includes(tokensPO[0]) && mejorScore === 0) {
      mejorScore = 1;
      mejorMatch = comp;
    }
  }

  return mejorMatch;
}

export async function obtenerMotivosGinSupabase(): Promise<GinMotivoConfig[]> {
  const { data, error } = await supabase
    .from("gin_motivos")
    .select("*")
    .eq("activo", true)
    .order("motivo", { ascending: true });

  if (error) throw new Error(error.message);
  return (data || []) as GinMotivoConfig[];
}

export interface CrearGinInput {
  po: string;
  proveedor: string;
  org_code: string;
  factura: string;
  fecha_factura: string;
  motivo: string;
  unidad: string;
  comprador_uid: string;
  comprador_nombre: string;
  comprador_email: string;
  elaborado_por_uid: string;
  elaborado_por_nombre: string;
  comentarios_almacen: string;
  items: GinItemSeleccionado[];
  foto_factura_urls: GinArchivoLink[];
  imagen_material_urls: GinArchivoLink[];
}

// CREATE ATÓMICO vía RPC
export async function crearPendienteGinSupabase(datos: CrearGinInput): Promise<string> {
  const { data, error } = await supabase.rpc("gin_crear_pendiente_atomico", {
    p_po: datos.po,
    p_proveedor: datos.proveedor,
    p_org_code: datos.org_code,
    p_factura: datos.factura,
    p_fecha_factura: datos.fecha_factura || null,
    p_motivo: datos.motivo,
    p_unidad: datos.unidad,
    p_comprador_uid: datos.comprador_uid,
    p_comprador_nombre: datos.comprador_nombre,
    p_comprador_email: datos.comprador_email,
    p_elaborado_por_uid: datos.elaborado_por_uid,
    p_elaborado_por_nombre: datos.elaborado_por_nombre,
    p_comentarios_almacen: datos.comentarios_almacen,
    p_items: datos.items,
    p_foto_factura_urls: datos.foto_factura_urls,
    p_imagen_material_urls: datos.imagen_material_urls,
  });

  if (error) throw new Error(error.message);
  return data as string;
}

// READ agrupado por PEN
export async function listarPendientesGinAgrupados(filtros?: {
  compradorUid?: string;
  compradorNombre?: string;
}): Promise<GinPendienteAgrupado[]> {
  const { data, error } = await supabase
    .from("gin_pendientes")
    .select("*")
    .order("id", { ascending: false });

  if (error) throw new Error(error.message);

  let filas = (data || []) as GinPendienteRow[];

  if (filtros?.compradorUid || filtros?.compradorNombre) {
    const nombreBuscado = normalizarTextoGin(filtros.compradorNombre || "");
    const tokensBuscados = nombreBuscado.split(" ").filter((t) => t.length >= 2);

    filas = filas.filter((r) => {
      // 1. Coincidencia directa por UID de Firebase (registros nuevos o reasignados)
      if (filtros.compradorUid && r.comprador_uid === filtros.compradorUid) return true;

      // 2. Coincidencia normalizada por nombre (soporta "Ximena Escamilla" vs "Ximena Escamilla Moran" y tildes)
      const normFila = normalizarTextoGin(r.comprador_nombre);
      if (!normFila || tokensBuscados.length === 0) return false;
      if (normFila === nombreBuscado) return true;

      const tokensFila = normFila.split(" ").filter((t) => t.length >= 2);
      if (tokensFila.length >= 2 && tokensBuscados.length >= 2) {
        const minTokens = tokensFila.length <= tokensBuscados.length ? tokensFila : tokensBuscados;
        const maxTokens = tokensFila.length <= tokensBuscados.length ? tokensBuscados : tokensFila;
        return minTokens.every((t) => maxTokens.includes(t));
      }
      return false;
    });
  }

  const mapa = new Map<string, GinPendienteAgrupado>();

  for (const r of filas) {
    let grupo = mapa.get(r.pen);
    if (!grupo) {
      grupo = {
        pen: r.pen,
        fecha_inicio: r.fecha_inicio,
        factura: r.factura,
        proveedor: r.proveedor || "",
        po: r.po || "",
        unidad: r.unidad || "",
        motivo: r.motivo,
        fecha_factura: r.fecha_factura,
        estatus: r.estatus,
        comprador_uid: r.comprador_uid,
        comprador_nombre: r.comprador_nombre,
        comprador_email: r.comprador_email,
        comentarios_almacen: r.comentarios_almacen || "",
        foto_factura_urls: r.foto_factura_urls || [],
        imagen_material_urls: r.imagen_material_urls || [],
        elaborado_por_nombre: r.elaborado_por_nombre,
        gins: r.gins,
        comentarios_comprador: r.comentarios_comprador,
        fecha_cierre: r.fecha_cierre,
        partidas: [],
      };
      mapa.set(r.pen, grupo);
    }

    if (r.codigo || r.descripcion_material) {
      grupo.partidas.push({
        id: r.id,
        codigo: r.codigo || "",
        descripcion_material: r.descripcion_material || "",
        cantidad: r.cantidad || 0,
        ubicacion: r.ubicacion || "",
        comentarios_especificos: r.comentarios_especificos || "",
      });
    }
  }

  return Array.from(mapa.values());
}

// UPDATE ATÓMICO: Reasignar comprador (y reabrir si estaba cerrado)
export async function reasignarPendienteGinPorPen(
  pen: string,
  datos: {
    nuevoCompradorUid: string;
    nuevoCompradorNombre: string;
    nuevoCompradorEmail: string;
    notaReasignacion: string;
    reabrir?: boolean;
  }
): Promise<void> {
  const { error } = await supabase.rpc("gin_reasignar_pendiente_atomico", {
    p_pen: pen,
    p_nuevo_comprador_uid: datos.nuevoCompradorUid,
    p_nuevo_comprador_nombre: datos.nuevoCompradorNombre,
    p_nuevo_comprador_email: datos.nuevoCompradorEmail,
    p_nota_reasignacion: datos.notaReasignacion,
    p_reabrir: datos.reabrir ?? true,
  });

  if (error) throw new Error(error.message);
}

// UPDATE ATÓMICO: Editar datos de un pendiente
export async function editarPendienteGinPorPen(
  pen: string,
  datos: {
    po: string;
    proveedor: string;
    factura: string;
    fecha_factura: string;
    motivo: string;
    comentarios_almacen: string;
  }
): Promise<void> {
  const { error } = await supabase.rpc("gin_editar_pendiente_atomico", {
    p_pen: pen,
    p_po: datos.po,
    p_proveedor: datos.proveedor,
    p_factura: datos.factura,
    p_fecha_factura: datos.fecha_factura || null,
    p_motivo: datos.motivo,
    p_comentarios_almacen: datos.comentarios_almacen,
  });

  if (error) throw new Error(error.message);
}

// UPDATE ATÓMICO: Cerrar pendiente
export async function cerrarPendienteGinPorPen(
  pen: string,
  datos: {
    gins: string;
    comentarios_comprador: string;
  }
): Promise<void> {
  const { error } = await supabase.rpc("gin_cerrar_pendiente_atomico", {
    p_pen: pen,
    p_gins: datos.gins,
    p_comentarios_comprador: datos.comentarios_comprador,
  });

  if (error) throw new Error(error.message);
}

export interface GinPONormalizadaResultado {
  success: boolean;
  items: {
    ITEM_CODE: string;
    DESCRIPTION: string;
    QUANTITY: string;
    REQ_CANCELL: string;
    REQUESTOR: string;
    VENDOR_NAME: string;
    ORG_CODE: string;
    BUYER_NAME: string;
  }[];
  vendorName: string;
  orgCode: string;
  buyerName: string;
  buyerEmail: string;
  allowContinue: boolean;
}

export async function buscarPOSupabaseNormalizada(poNumber: string): Promise<GinPONormalizadaResultado> {
  const { data, error } = await supabase.rpc("gin_buscar_po_normalizada", {
    p_po_number: poNumber.trim().toUpperCase(),
  });

  if (error) throw new Error(error.message);

  const filas = (data || []) as {
    item_code: string | null;
    description: string | null;
    quantity: string | null;
    req_cancell: string | null;
    requestor_sistema: string | null;
    requestor_normalizado: string | null;
    vendor_name: string | null;
    org_code: string | null;
    buyer_sistema: string | null;
    buyer_normalizado: string | null;
    buyer_correo: string | null;
  }[];

  if (filas.length === 0) {
    return {
      success: false,
      items: [],
      vendorName: "",
      orgCode: "",
      buyerName: "",
      buyerEmail: "",
      allowContinue: true,
    };
  }

  const primera = filas[0];
  return {
    success: true,
    items: filas.map((f) => ({
      ITEM_CODE: f.item_code || "",
      DESCRIPTION: f.description || "",
      QUANTITY: f.quantity || "0",
      REQ_CANCELL: f.req_cancell || "",
      REQUESTOR: f.requestor_normalizado || f.requestor_sistema || "",
      VENDOR_NAME: f.vendor_name || "",
      ORG_CODE: f.org_code || "",
      BUYER_NAME: f.buyer_normalizado || f.buyer_sistema || "",
    })),
    vendorName: primera.vendor_name || "",
    orgCode: primera.org_code || "",
    buyerName: primera.buyer_normalizado || primera.buyer_sistema || "",
    buyerEmail: primera.buyer_correo || "",
    allowContinue: false,
  };
}

// DELETE ATÓMICO: Eliminar pendiente completo
export async function eliminarPendienteGinPorPen(pen: string): Promise<void> {
  const { error } = await supabase.rpc("gin_eliminar_pendiente_atomico", {
    p_pen: pen,
  });

  if (error) throw new Error(error.message);
}