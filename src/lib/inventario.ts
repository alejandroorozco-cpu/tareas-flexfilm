// ============================================================
// Servicio de Inventario
// ============================================================
import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  Timestamp,
} from "firebase/firestore";
import { db } from "./firebase";
import type {
  ProductoInventario,
  MovimientoInventario,
  UnidadMedida,
} from "@/types";

const INV_PERSONAL = "inventario_personal";
const INV_MOVIMIENTOS = "inventario_movimientos";

// ============================================================
// Crear producto
// ============================================================
export interface DatosNuevoProducto {
  operadorUid: string;
  operadorNombre: string;
  montacargas: string;
  linea: string;
  descripcion: string;
  unidadMedida: UnidadMedida;
  cantidadInicial: number;
}

export async function crearProducto(
  datos: DatosNuevoProducto
): Promise<string> {
  const ref = doc(collection(db, INV_PERSONAL));
  const ahora = Date.now();

  const nuevo: ProductoInventario = {
    id: ref.id,
    operadorUid: datos.operadorUid,
    operadorNombre: datos.operadorNombre,
    montacargas: datos.montacargas,
    linea: datos.linea,
    descripcion: datos.descripcion,
    unidadMedida: datos.unidadMedida,
    cantidadInicial: datos.cantidadInicial,
    stockActual: datos.cantidadInicial,
    totalEntregado: 0,
    creadoEn: ahora,
    actualizadoEn: ahora,
    ultimoEnModificarUid: datos.operadorUid,
    ultimoEnModificarNombre: datos.operadorNombre,
    ultimoEnModificarFecha: ahora,
  };

  await setDoc(ref, nuevo);
  return ref.id;
}

// ============================================================
// Registrar movimiento (entrada o salida)
// ============================================================
export interface DatosMovimiento {
  productoId: string;
  tipo: "entrada" | "salida";
  cantidad: number;
  motivo: string;
  uid: string;
  nombre: string;
}

export async function registrarMovimiento(
  datos: DatosMovimiento
): Promise<void> {
  if (datos.cantidad <= 0) throw new Error("Cantidad debe ser mayor a 0");

  // Obtener el producto
  const prodRef = doc(db, INV_PERSONAL, datos.productoId);
  const prodSnap = await getDocs(
    query(collection(db, INV_PERSONAL), where("id", "==", datos.productoId))
  );
  if (prodSnap.empty) throw new Error("Producto no encontrado");

  const producto = prodSnap.docs[0].data() as ProductoInventario;
  const ahora = Date.now();

  // Calcular nuevo stock
  const nuevoStock =
    datos.tipo === "entrada"
      ? producto.stockActual + datos.cantidad
      : producto.stockActual - datos.cantidad;

  if (nuevoStock < 0) {
    throw new Error("No hay suficiente stock para esa salida");
  }

  const nuevoTotalEntregado =
    datos.tipo === "salida"
      ? producto.totalEntregado + datos.cantidad
      : producto.totalEntregado;

  // Actualizar producto
  await updateDoc(prodRef, {
    stockActual: nuevoStock,
    totalEntregado: nuevoTotalEntregado,
    actualizadoEn: ahora,
    ultimoEnModificarUid: datos.uid,
    ultimoEnModificarNombre: datos.nombre,
    ultimoEnModificarFecha: ahora,
  });

  // Crear movimiento
  const movRef = doc(collection(db, INV_MOVIMIENTOS));
  const mov: MovimientoInventario = {
    id: movRef.id,
    productoId: datos.productoId,
    operadorUid: producto.operadorUid,
    tipo: datos.tipo,
    cantidad: datos.cantidad,
    motivo: datos.motivo,
    uid: datos.uid,
    nombre: datos.nombre,
    fecha: ahora,
  };
  await setDoc(movRef, mov);
}

// ============================================================
// Obtener productos de un operador
// ============================================================
export async function obtenerProductosOperador(
  operadorUid: string
): Promise<ProductoInventario[]> {
  const q = query(
    collection(db, INV_PERSONAL),
    where("operadorUid", "==", operadorUid),
    orderBy("linea", "asc"),
    orderBy("descripcion", "asc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as ProductoInventario);
}

// ============================================================
// Obtener TODOS los productos (para global)
// ============================================================
export async function obtenerTodosProductos(): Promise<ProductoInventario[]> {
  const q = query(
    collection(db, INV_PERSONAL),
    orderBy("linea", "asc"),
    orderBy("descripcion", "asc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as ProductoInventario);
}

// ============================================================
// Eliminar producto
// ============================================================
export async function eliminarProducto(productoId: string): Promise<void> {
  const q = query(
    collection(db, INV_PERSONAL),
    where("id", "==", productoId)
  );
  const snap = await getDocs(q);
  if (snap.empty) return;
  await deleteDoc(snap.docs[0].ref);
}

// ============================================================
// Obtener movimientos de un producto (ultimos N dias)
// ============================================================
export async function obtenerMovimientosProducto(
  productoId: string,
  diasMax = 5
): Promise<MovimientoInventario[]> {
  const limite = Date.now() - diasMax * 24 * 60 * 60 * 1000;
  const q = query(
    collection(db, INV_MOVIMIENTOS),
    where("productoId", "==", productoId),
    orderBy("fecha", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => d.data() as MovimientoInventario)
    .filter((m) => m.fecha >= limite);
}

// ============================================================
// Limpieza automatica: borra movimientos > 5 dias
// Se llama al abrir la pagina de inventario
// ============================================================
export async function limpiarMovimientosViejos(): Promise<number> {
  const limite = Date.now() - 5 * 24 * 60 * 60 * 1000;
  const snap = await getDocs(collection(db, INV_MOVIMIENTOS));

  let borrados = 0;
  for (const d of snap.docs) {
    const mov = d.data() as MovimientoInventario;
    if (mov.fecha < limite) {
      await deleteDoc(d.ref);
      borrados++;
    }
  }
  return borrados;
}

