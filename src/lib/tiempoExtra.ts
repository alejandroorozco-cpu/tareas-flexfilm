// ============================================================
// Servicio de Tiempo Extra
// ============================================================
import {
  collection,
  doc,
  setDoc,
  getDocs,
  query,
  orderBy,
  limit,
  updateDoc,
} from "firebase/firestore";
import { db } from "./firebase";

export type TipoDia = "Habil" | "Sabado" | "Domingo" | "Festivo";
export type Motivo = "Emergencia" | "Cierre" | "Auditoria";

export interface BloqueTiempoExtra {
  fechaAplicacion: string;
  horaInicio: string;
  horaFin: string;
  totalHoras: string;
  tipoDia: TipoDia;
  motivo: Motivo;
  descripcion: string;
  pudoPlanearse: boolean;
  explicacion: string;
}

export interface SolicitudTiempoExtra {
  id: string;
  folio: string;
  // Datos empleado
  nombreCompleto: string;
  noEmpleado: string;
  departamento: string;
  turno: string;
  puesto: string;
  categoria: "Sindicalizado" | "No Sindicalizado";
  // Bloques de tiempo extra
  bloques: BloqueTiempoExtra[];
  // Meta
  creadaEn: number;
  creadaPor: string;
  creadaPorNombre: string;
  pdfUrl?: string | null;
  // Soft delete
  eliminada?: boolean;
  eliminadaEn?: number;
  eliminadaPor?: string;
  eliminadaPorNombre?: string;
  // Ediciones
  editadaEn?: number;
  editadaPor?: string;
  editadaPorNombre?: string;
  ediciones?: number;
}

const COLECCION = "tiempo_extra";

// ------------------------------------------------------------
// Generar folio secuencial FO-XXXXXX
// ------------------------------------------------------------
export async function generarFolio(): Promise<string> {
  const ahora = Date.now();
  const folio = "FO-" + String(ahora).slice(-6);
  return folio;
}

// ------------------------------------------------------------
// Crear solicitud
// ------------------------------------------------------------
export async function crearSolicitud(
  datos: Omit<SolicitudTiempoExtra, "id" | "creadaEn" | "folio">
): Promise<string> {
  const folio = await generarFolio();
  const ref = doc(db, COLECCION, folio);
  const solicitud: SolicitudTiempoExtra = {
    ...datos,
    id: folio,
    folio,
    creadaEn: Date.now(),
    eliminada: false,
    ediciones: 0,
  };
  await setDoc(ref, solicitud);
  return folio;
}

// ------------------------------------------------------------
// Listar solicitudes (ultimas 200, sin eliminadas)
// ------------------------------------------------------------
export async function listarSolicitudes(): Promise<SolicitudTiempoExtra[]> {
  const q = query(
    collection(db, COLECCION),
    orderBy("creadaEn", "desc"),
    limit(200)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => d.data() as SolicitudTiempoExtra)
    .filter((s) => !s.eliminada);
}

// ------------------------------------------------------------
// Actualizar solicitud (solo admin)
// ------------------------------------------------------------
export async function actualizarSolicitud(
  folio: string,
  datos: Partial<Pick<SolicitudTiempoExtra,
    "nombreCompleto" | "noEmpleado" | "departamento" | "turno" | "puesto" | "categoria" | "bloques"
  >>,
  usuario: { uid: string; nombre: string }
): Promise<void> {
  const ref = doc(db, COLECCION, folio);

  // Obtener ediciones previas para incrementar
  const snap = await getDocs(query(collection(db, COLECCION)));
  const actual = snap.docs.find((d) => d.id === folio)?.data() as SolicitudTiempoExtra | undefined;
  const edicionesActuales = actual?.ediciones ?? 0;

  await updateDoc(ref, {
    ...datos,
    editadaEn: Date.now(),
    editadaPor: usuario.uid,
    editadaPorNombre: usuario.nombre,
    ediciones: edicionesActuales + 1,
  });
}

// ------------------------------------------------------------
// Eliminar solicitud (soft delete)
// ------------------------------------------------------------
export async function eliminarSolicitud(
  folio: string,
  usuario: { uid: string; nombre: string }
): Promise<void> {
  const ref = doc(db, COLECCION, folio);
  await updateDoc(ref, {
    eliminada: true,
    eliminadaEn: Date.now(),
    eliminadaPor: usuario.uid,
    eliminadaPorNombre: usuario.nombre,
  });
}

// ------------------------------------------------------------
// Formatear fecha YYYY-MM-DD a DD/MM/YYYY
// ------------------------------------------------------------
export function formatearFecha(fecha: string): string {
  if (!fecha) return "";
  const [y, m, d] = fecha.split("-");
  return d + "/" + m + "/" + y;
}