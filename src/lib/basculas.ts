// ============================================================
// Servicio de Básculas — CRUD + QR
// IDs: BAS-01, BAS-02, ...
// Lógica: reutiliza vírgenes, salta activos, ordena numérico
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
// Formatear número a ID: 1 → BAS-01, 12 → BAS-12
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
// Generar N IDs:
//   1. Reutiliza vírgenes existentes (ordenados)
//   2. Si faltan, crea nuevos desde max(activos) + 1
//   3. Devuelve ordenado numérico ascendente
// ------------------------------------------------------------
export async function generarYReservarIds(
  cantidad: number,
  usuario: { uid: string; nombre: string }
): Promise<string[]> {
  // 1. Traer todos los documentos
  const snap = await getDocs(collection(db, COLECCION));

  const virgenes: number[] = [];
  let maxActivo = 0;

  snap.docs.forEach((d) => {
    const data = d.data() as Bascula;
    const num = extraerNumero(d.id);
    if (num === 0) return;

    // Contar eliminados como "activos" para no reutilizar su ID
    if (data.virgen === true && !data.eliminada) {
      virgenes.push(num);
    } else {
      // Activos o eliminados → ocupan el número
      if (num > maxActivo) maxActivo = num;
    }
  });

  // 2. Ordenar vírgenes ascendente
  virgenes.sort((a, b) => a - b);

  // 3. Armar resultado
  const resultado: number[] = [];

  // 3a. Tomar vírgenes primero
  for (const num of virgenes) {
    if (resultado.length >= cantidad) break;
    resultado.push(num);
  }

  // 3b. Si faltan, generar nuevos
  let siguiente = maxActivo + 1;
  const batch = writeBatch(db);
  const nuevos: number[] = [];

  while (resultado.length + nuevos.length < cantidad) {
    // Saltar los que ya están en resultado (por vírgenes reutilizados)
    if (!resultado.includes(siguiente) && !nuevos.includes(siguiente)) {
      nuevos.push(siguiente);

      const id = formatearId(siguiente);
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
    siguiente++;
  }

  // 4. Commit solo si hay nuevos
  if (nuevos.length > 0) {
    await batch.commit();
  }

  // 5. Unir todo y ordenar numérico ascendente
  const todos = [...resultado, ...nuevos].sort((a, b) => a - b);

  return todos.map((n) => formatearId(n));
}

// ------------------------------------------------------------
// Verificar si un ID existe
// ------------------------------------------------------------
export async function existeIdBascula(id: string): Promise<boolean> {
  const snap = await getDoc(doc(db, COLECCION, id));
  return snap.exists();
}

// ------------------------------------------------------------
// Activar báscula virgen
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
// Listar básculas activas
// ------------------------------------------------------------
export async function listarBasculas(): Promise<Bascula[]> {
  const q = query(collection(db, COLECCION), orderBy("creadoEn", "desc"));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => d.data() as Bascula)
    .filter((b) => !b.eliminada && b.virgen === false);
}

// ------------------------------------------------------------
// Obtener báscula activa
// ------------------------------------------------------------
export async function obtenerBascula(id: string): Promise<Bascula | null> {
  const snap = await getDoc(doc(db, COLECCION, id));
  if (!snap.exists()) return null;
  const data = snap.data() as Bascula;
  if (data.eliminada || data.virgen) return null;
  return data;
}

// ------------------------------------------------------------
// Obtener báscula virgen
// ------------------------------------------------------------
export async function obtenerBasculaVirgen(id: string): Promise<Bascula | null> {
  const snap = await getDoc(doc(db, COLECCION, id));
  if (!snap.exists()) return null;
  const data = snap.data() as Bascula;
  if (data.virgen === true && !data.eliminada) return data;
  return null;
}

// ------------------------------------------------------------
// Actualizar báscula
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

  // Limpiar undefined (Firestore no los acepta)
  const datosLimpios: any = {};
  for (const [key, value] of Object.entries(datos)) {
    if (value !== undefined) {
      datosLimpios[key] = value;
    }
  }

  const updates: any = {
    ...datosLimpios,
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