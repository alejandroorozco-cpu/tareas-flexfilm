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
  };
  await setDoc(ref, solicitud);
  return folio;
}

// ------------------------------------------------------------
// Listar solicitudes (ultimas 50)
// ------------------------------------------------------------
export async function listarSolicitudes(): Promise<SolicitudTiempoExtra[]> {
  const q = query(
    collection(db, COLECCION),
    orderBy("creadaEn", "desc"),
    limit(50)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as SolicitudTiempoExtra);
}

// ------------------------------------------------------------
// Formatear fecha YYYY-MM-DD a DD/MM/YYYY
// ------------------------------------------------------------
export function formatearFecha(fecha: string): string {
  if (!fecha) return "";
  const [y, m, d] = fecha.split("-");
  return d + "/" + m + "/" + y;
}
