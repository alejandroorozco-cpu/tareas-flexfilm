// ============================================================
// Servicio de Pedidos
// ============================================================
import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
} from "firebase/firestore";
import { db } from "./firebase";
import type { Pedido, TipoCarga } from "@/types";

const COLECCION = "pedidos";

export interface DatosNuevoPedido {
  material: string;
  cantidad: number;
  tipoCarga: TipoCarga;
  notas: string;
  solicitadoPorUid: string;
  solicitadoPorNombre: string;
  montacargas: string;
}

export async function crearPedido(datos: DatosNuevoPedido): Promise<string> {
  const ref = doc(collection(db, COLECCION));
  const ahora = Date.now();

  const nuevo: Pedido = {
    id: ref.id,
    material: datos.material.trim(),
    cantidad: datos.cantidad,
    tipoCarga: datos.tipoCarga,
    notas: datos.notas.trim(),
    solicitadoPorUid: datos.solicitadoPorUid,
    solicitadoPorNombre: datos.solicitadoPorNombre,
    montacargas: datos.montacargas,
    creadoEn: ahora,
    actualizadoEn: ahora,
    editadoPorUid: null,
    editadoPorNombre: null,
  };

  await setDoc(ref, nuevo);
  return ref.id;
}

export async function obtenerPedidos(diasMax = 3): Promise<Pedido[]> {
  const limite = Date.now() - diasMax * 24 * 60 * 60 * 1000;
  const q = query(collection(db, COLECCION), orderBy("creadoEn", "desc"));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => d.data() as Pedido)
    .filter((p) => p.creadoEn >= limite);
}

export async function actualizarPedido(
  id: string,
  cambios: {
    material: string;
    cantidad: number;
    tipoCarga: TipoCarga;
    notas: string;
  },
  uid: string,
  nombre: string
): Promise<void> {
  const ref = doc(db, COLECCION, id);
  await updateDoc(ref, {
    material: cambios.material.trim(),
    cantidad: cambios.cantidad,
    tipoCarga: cambios.tipoCarga,
    notas: cambios.notas.trim(),
    actualizadoEn: Date.now(),
    editadoPorUid: uid,
    editadoPorNombre: nombre,
  });
}

export async function eliminarPedido(id: string): Promise<void> {
  await deleteDoc(doc(db, COLECCION, id));
}

export async function limpiarPedidosViejos(): Promise<number> {
  const limite = Date.now() - 3 * 24 * 60 * 60 * 1000;
  const snap = await getDocs(collection(db, COLECCION));
  let borrados = 0;
  for (const d of snap.docs) {
    const p = d.data() as Pedido;
    if (p.creadoEn < limite) {
      await deleteDoc(d.ref);
      borrados++;
    }
  }
  return borrados;
}
