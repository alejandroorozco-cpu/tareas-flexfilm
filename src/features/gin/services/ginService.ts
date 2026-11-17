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

export async function obtenerMotivosGinSupabase(): Promise<GinMotivoConfig[]> {
  const { data, error } = await supabase
    .from("gin_motivos")
    .select("*")
    .eq("activo", true)
    .order("motivo", { ascending: true });

  if (error) throw new Error(error.message);
  return (data || []) as GinMotivoConfig[];
}

export async function generarSiguientePen(): Promise<string> {
  const { data, error } = await supabase
    .from("gin_pendientes")
    .select("pen")
    .order("id", { ascending: false })
    .limit(50);

  if (error) throw new Error(error.message);

  let maxNum = 0;
  for (const row of data || []) {
    const match = (row.pen || "").match(/^PEN-(\d+)$/i);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return "PEN-" + String(maxNum + 1).padStart(4, "0");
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

export async function crearPendienteGinSupabase(
  datos: CrearGinInput
): Promise<string> {
  const pen = await generarSiguientePen();
  const ahoraIso = new Date().toISOString();

  const filasAInsertar =
    datos.items.length > 0
      ? datos.items.map((it) => ({
          pen,
          fecha_inicio: ahoraIso,
          factura: datos.factura,
          proveedor: datos.proveedor,
          po: datos.po,
          codigo: it.ITEM_CODE,
          descripcion_material: it.DESCRIPTION,
          cantidad: parseFloat(it.QUANTITY) || 0,
          unidad: datos.unidad,
          ubicacion: it.UBICACION,
          comentarios_especificos: it.COMENTARIOS,
          motivo: datos.motivo,
          fecha_factura: datos.fecha_factura || null,
          estatus: "Pendiente",
          comprador_uid: datos.comprador_uid,
          comprador_nombre: datos.comprador_nombre,
          comprador_email: datos.comprador_email,
          comentarios_almacen: datos.comentarios_almacen,
          foto_factura_urls: datos.foto_factura_urls,
          imagen_material_urls: datos.imagen_material_urls,
          elaborado_por_uid: datos.elaborado_por_uid,
          elaborado_por_nombre: datos.elaborado_por_nombre,
          org_code: datos.org_code,
        }))
      : [
          {
            pen,
            fecha_inicio: ahoraIso,
            factura: datos.factura,
            proveedor: datos.proveedor,
            po: datos.po,
            codigo: "",
            descripcion_material: "",
            cantidad: 0,
            unidad: datos.unidad,
            ubicacion: "",
            comentarios_especificos: "",
            motivo: datos.motivo,
            fecha_factura: datos.fecha_factura || null,
            estatus: "Pendiente",
            comprador_uid: datos.comprador_uid,
            comprador_nombre: datos.comprador_nombre,
            comprador_email: datos.comprador_email,
            comentarios_almacen: datos.comentarios_almacen,
            foto_factura_urls: datos.foto_factura_urls,
            imagen_material_urls: datos.imagen_material_urls,
            elaborado_por_uid: datos.elaborado_por_uid,
            elaborado_por_nombre: datos.elaborado_por_nombre,
            org_code: datos.org_code,
          },
        ];

  const { error } = await supabase.from("gin_pendientes").insert(filasAInsertar);
  if (error) throw new Error(error.message);

  return pen;
}

function normalizarTexto(txt: string): string {
  return (txt || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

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
    const nombreBuscado = normalizarTexto(filtros.compradorNombre || "");
    filas = filas.filter((r) => {
      if (filtros.compradorUid && r.comprador_uid === filtros.compradorUid) return true;
      if (nombreBuscado && normalizarTexto(r.comprador_nombre) === nombreBuscado) return true;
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

export async function cerrarPendienteGinPorPen(
  pen: string,
  datos: {
    gins: string;
    comentarios_comprador: string;
  }
): Promise<void> {
  const { error } = await supabase
    .from("gin_pendientes")
    .update({
      estatus: "Cerrado",
      gins: datos.gins,
      comentarios_comprador: datos.comentarios_comprador,
      fecha_cierre: new Date().toISOString(),
    })
    .eq("pen", pen);

  if (error) throw new Error(error.message);
}