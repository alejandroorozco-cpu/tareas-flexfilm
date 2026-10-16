// ============================================================
// Servicio de Básculas — CRUD + QR
// IDs secuenciales: BAS-01, BAS-02, BAS-03, ...
// ============================================================
import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "./firebase";
import type { Bascula, RegistroCalibracion } from "@/types";

const COLECCION = "basculas";

// ------------------------------------------------------------
// Formatear número a ID: 1 → BAS-01, 12 → BAS-12, 123 → BAS-123
// Mínimo 2 dígitos, sin padding extra
// ------------------------------------------------------------
export function formatearId(numero: number): string {
  if (numero < 10) return `BAS-0${numero}`;
  return `BAS-${numero}`;
}

// ------------------------------------------------------------
// Extraer número de un ID: "BAS-05" → 5
// ------------------------------------------------------------
export function extraerNumero(id: string): number {
  const match = id.match(/^BAS-(\d+)$/);
  return match ? parseInt(match[1], 10) : 0;
}

// ------------------------------------------------------------
// Obtener el número más alto de todos los IDs en Firestore
// (incluyendo eliminados, para NO reutilizar)
// ------------------------------------------------------------
export async function obtenerSiguienteNumero(): Promise<number> {
  const snap = await getDocs(collection(db, COLECCION));
  if (snap.empty) return 1;

  let max = 0;
  snap.docs.forEach((d) => {
    const num = extraerNumero(d.id);
    if (num > max) max = num;
  });

  return max + 1;
}

// ------------------------------------------------------------
// Generar N IDs consecutivos (a partir del máximo + 1)
// Reserva cada uno en Firestore con virgen: true
// ------------------------------------------------------------
export async function generarYReservarIds(
  cantidad: number,
  usuario: { uid: string; nombre: string }
): Promise<string[]> {
  const siguiente = await obtenerSiguienteNumero();
  const ids: string[] = [];
  const batch = writeBatch(db);

  for (let i = 0; i < cantidad; i++) {
    const num = siguiente + i;
    const id = formatearId(num);
    ids.push(id);

    const ref = doc(db, COLECCION, id);
    batch.set(ref, {
      id,
      virgen: true,
      creadoEn: Date.now(),
      creadoPor: usuario.uid,
      creadoPorNombre: usuario.nombre,
      eliminada: false,
    });
  }

  await batch.commit();
  return ids;
}

// ------------------------------------------------------------
// Verificar si un ID ya existe
// ------------------------------------------------------------
export async function existeIdBascula(id: string): Promise<boolean> {
  const snap = await getDoc(doc(db, COLECCION, id));
  return snap.exists();
}

// ------------------------------------------------------------
// Activar báscula virgen (al escanear + calibrar)
// ------------------------------------------------------------
export async function activarBascula(
  id: string,
  datos: Omit<
    Bascula,
    | "id"
    | "creadoEn"
    | "creadoPor"
    | "creadoPorNombre"
    | "eliminada"
    | "virgen"
  >,
  usuario: { uid: string; nombre: string }
): Promise<void> {
  const ref = doc(db, COLECCION, id);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    throw new Error(`El ID ${id} no está reservado. Genéralo primero.`);
  }

  // Verificar nombre único
  const q = query(
    collection(db, COLECCION),
    where("nombre", "==", datos.nombre)
  );
  const nameSnap = await getDocs(q);
  const conNombre = nameSnap.docs.filter(
    (d) => d.id !== id && !d.data().eliminada
  );
  if (conNombre.length > 0) {
    throw new Error(`Ya existe una báscula con el nombre "${datos.nombre}"`);
  }

  await updateDoc(ref, {
    ...datos,
    virgen: false,
    activadoEn: Date.now(),
    activadoPor: usuario.uid,
    activadoPorNombre: usuario.nombre,
    actualizadoEn: Date.now(),
    actualizadoPor: usuario.uid,
    actualizadoPorNombre: usuario.nombre,
  });
}

// ------------------------------------------------------------
// Listar todas las básculas activas (virgen: false)
// ------------------------------------------------------------
export async function listarBasculas(): Promise<Bascula[]> {
  const q = query(collection(db, COLECCION), orderBy("creadoEn", "desc"));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => d.data() as Bascula)
    .filter((b) => !b.eliminada && b.virgen === false);
}

// ------------------------------------------------------------
// Obtener una báscula por ID (retorna null si virgen o eliminada)
// ------------------------------------------------------------
export async function obtenerBascula(id: string): Promise<Bascula | null> {
  const snap = await getDoc(doc(db, COLECCION, id));
  if (!snap.exists()) return null;
  const data = snap.data() as Bascula;
  if (data.eliminada || data.virgen) return null;
  return data;
}

// ------------------------------------------------------------
// Obtener una báscula virgen (para saber si hay que calibrar)
// ------------------------------------------------------------
export async function obtenerBasculaVirgen(id: string): Promise<Bascula | null> {
  const snap = await getDoc(doc(db, COLECCION, id));
  if (!snap.exists()) return null;
  const data = snap.data() as Bascula;
  if (data.virgen === true) return data;
  return null;
}

// ------------------------------------------------------------
// Actualizar báscula activa (agrega historial si se pide)
// ------------------------------------------------------------
export async function actualizarBascula(
  id: string,
  datos: Partial<Omit<Bascula, "id" | "creadoEn" | "creadoPor" | "creadoPorNombre">>,
  usuario: { uid: string; nombre: string },
  guardarEnHistorial: boolean = false
): Promise<void> {
  const ref = doc(db, COLECCION, id);
  const actual = await obtenerBascula(id);
  if (!actual) throw new Error("Báscula no encontrada");

  if (datos.nombre && datos.nombre !== actual.nombre) {
    const q = query(
      collection(db, COLECCION),
      where("nombre", "==", datos.nombre)
    );
    const snap = await getDocs(q);
    const otras = snap.docs.filter((d) => d.id !== id && !d.data().eliminada);
    if (otras.length > 0) {
      throw new Error(`Ya existe una báscula con el nombre "${datos.nombre}"`);
    }
  }

  const updates: any = {
    ...datos,
    actualizadoEn: Date.now(),
    actualizadoPor: usuario.uid,
    actualizadoPorNombre: usuario.nombre,
  };

  if (guardarEnHistorial && actual.fechaCalibracion) {
    const registroAnterior: RegistroCalibracion = {
      fecha: actual.fechaCalibracion,
      tecnico: actual.tecnico || "",
      resultado: actual.resultado || "aprobado",
      notas: actual.notas,
      fotoBascula: actual.fotoBascula,
      certificados: actual.certificados,
      gps: actual.gps,
      actualizadoEn: actual.actualizadoEn || actual.creadoEn,
      actualizadoPor: actual.actualizadoPor || actual.creadoPor,
      actualizadoPorNombre:
        actual.actualizadoPorNombre || actual.creadoPorNombre,
    };
    updates.historialCalibraciones = [
      ...(actual.historialCalibraciones || []),
      registroAnterior,
    ];
  }

  await updateDoc(ref, updates);
}

// ------------------------------------------------------------
// Eliminar (soft delete)
// ------------------------------------------------------------
export async function eliminarBascula(
  id: string,
  usuario: { uid: string; nombre: string }
): Promise<void> {
  await updateDoc(doc(db, COLECCION, id), {
    eliminada: true,
    actualizadoEn: Date.now(),
    actualizadoPor: usuario.uid,
    actualizadoPorNombre: usuario.nombre,
  });
}