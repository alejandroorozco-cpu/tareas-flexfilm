// ============================================================
// Helpers de Firestore
// ============================================================
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  runTransaction,
  query,
  orderBy,
  limit,
  getDocs,
} from "firebase/firestore";
import { db } from "./firebase";
import { numeroTarea, numeroIncidencia } from "./numeracion";
import type {
  Tarea,
  Incidencia,
  ConfigSistema,
  TipoTarea,
} from "@/types";

const CONFIG_INICIAL: ConfigSistema = {
  ultimoNumeroTarea: 0,
  ultimoNumeroIncidencia: 0,
  umbralAlertaComidaMin: 40,
  minutosComida: 30,
  nombreEmpresa: "Flex Film",
  zonasTrabajo: [],
  version: "1.0.0",
};

const CONFIG_REF = () => doc(db, "config", "sistema");

export async function obtenerConfig(): Promise<ConfigSistema | null> {
  const snap = await getDoc(CONFIG_REF());
  if (!snap.exists()) return null;
  return snap.data() as ConfigSistema;
}

export async function inicializarConfig(): Promise<ConfigSistema> {
  const existente = await obtenerConfig();
  if (existente) return existente;
  await setDoc(CONFIG_REF(), CONFIG_INICIAL);
  return CONFIG_INICIAL;
}

// ------------------------------------------------------------
// Crear tarea
// ------------------------------------------------------------
export interface DatosNuevaTarea {
  titulo: string;
  descripcion: string;
  tipo: TipoTarea;
  asignadoA: string;
  asignadoPor: string;
  montacargas: string;
  colorTarjeta: string;
  autoasignada: boolean;
  fotosReferencia?: string[];
}

export async function crearTarea(datos: DatosNuevaTarea): Promise<string> {
  const configRef = CONFIG_REF();

  const numeroGenerado = await runTransaction(db, async (tx) => {
    const snap = await tx.get(configRef);
    const actual = snap.exists()
      ? (snap.data() as ConfigSistema)
      : CONFIG_INICIAL;
    const siguiente = actual.ultimoNumeroTarea + 1;
    tx.set(
      configRef,
      { ...actual, ultimoNumeroTarea: siguiente },
      { merge: true }
    );
    return siguiente;
  });

  const numero = numeroTarea(numeroGenerado);

  const nueva: Tarea = {
    numero,
    titulo: datos.titulo,
    descripcion: datos.descripcion,
    estatus: "pendiente",
    tipo: datos.tipo,
    asignadoA: datos.asignadoA,
    asignadoPor: datos.asignadoPor,
    montacargas: datos.montacargas,
    colorTarjeta: datos.colorTarjeta,
    autoasignada: datos.autoasignada,
    creadaEn: Date.now(),
    iniciadaEn: null,
    ultimoInicioMs: null,
    tiempoAcumuladoMs: 0,
    finalizadaEn: null,
    finalizadaPor: null,
    canceladaPor: null,
    motivoCancelacion: null,
    fotoInicio: null,
    motivoSinFotoInicio: null,
    fotosFin: [],
    motivoSinFotoFin: null,
    fotosReferencia: datos.fotosReferencia ?? [],
  };

  await setDoc(doc(db, "tareas_activas", numero), nueva);
  return numero;
}

// ------------------------------------------------------------
// Iniciar tarea
// ------------------------------------------------------------
export interface DatosInicioTarea {
  fotoUrl: string | null;
  motivoSinFoto: string | null;
}

export async function iniciarTarea(
  numero: string,
  datos: DatosInicioTarea
) {
  const ref = doc(db, "tareas_activas", numero);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("Tarea no encontrada");
    const t = snap.data() as Tarea;
    if (t.estatus === "en_ejecucion") return;

    const ahora = Date.now();
    tx.update(ref, {
      estatus: "en_ejecucion",
      iniciadaEn: t.iniciadaEn ?? ahora,
      ultimoInicioMs: ahora,
      fotoInicio: datos.fotoUrl ?? null,
      motivoSinFotoInicio: datos.motivoSinFoto ?? null,
    });
  });
}

export async function pausarTarea(numero: string) {
  const ref = doc(db, "tareas_activas", numero);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("Tarea no encontrada");
    const t = snap.data() as Tarea;
    if (t.estatus !== "en_ejecucion" || !t.ultimoInicioMs) return;

    const ahora = Date.now();
    const delta = ahora - t.ultimoInicioMs;
    tx.update(ref, {
      estatus: "pausada",
      ultimoInicioMs: null,
      tiempoAcumuladoMs: t.tiempoAcumuladoMs + delta,
    });
  });
}

export async function continuarTarea(
  numero: string,
  datos: DatosInicioTarea
) {
  const ref = doc(db, "tareas_activas", numero);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("Tarea no encontrada");
    const t = snap.data() as Tarea;
    if (t.estatus === "en_ejecucion") return;

    const ahora = Date.now();
    const fotoInicio =
      datos.fotoUrl != null ? datos.fotoUrl : t.fotoInicio ?? null;
    const motivoSinFotoInicio =
      datos.motivoSinFoto != null
        ? datos.motivoSinFoto
        : t.motivoSinFotoInicio ?? null;

    tx.update(ref, {
      estatus: "en_ejecucion",
      ultimoInicioMs: ahora,
      fotoInicio,
      motivoSinFotoInicio,
    });
  });
}

// ------------------------------------------------------------
// Finalizar tarea
// ------------------------------------------------------------
export async function finalizarTarea(
  numero: string,
  uidFinaliza: string,
  fotos: string[],
  motivoSinFoto: string | null
) {
  const refActiva = doc(db, "tareas_activas", numero);
  const refHistorico = doc(db, "tareas_historico", numero);

  const tareaFinal = await runTransaction(db, async (tx) => {
    const snap = await tx.get(refActiva);
    if (!snap.exists()) throw new Error("Tarea no encontrada");
    const t = snap.data() as Tarea;

    const ahora = Date.now();
    let tiempoFinal = t.tiempoAcumuladoMs;
    if (t.estatus === "en_ejecucion" && t.ultimoInicioMs) {
      tiempoFinal += ahora - t.ultimoInicioMs;
    }

    const finalizada: Tarea = {
      ...t,
      estatus: "finalizada",
      finalizadaEn: ahora,
      finalizadaPor: uidFinaliza,
      tiempoAcumuladoMs: tiempoFinal,
      ultimoInicioMs: null,
      fotosFin: fotos,
      motivoSinFotoFin: motivoSinFoto,
    };

    tx.set(refHistorico, finalizada);
    tx.delete(refActiva);
    return finalizada;
  });

  return tareaFinal;
}

// ------------------------------------------------------------
// Cancelar tarea
// ------------------------------------------------------------
export async function cancelarTarea(
  numero: string,
  uidCancela: string,
  motivo: string
) {
  const refActiva = doc(db, "tareas_activas", numero);
  const refHistorico = doc(db, "tareas_historico", numero);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(refActiva);
    if (!snap.exists()) throw new Error("Tarea no encontrada");
    const t = snap.data() as Tarea;

    const ahora = Date.now();
    let tiempoFinal = t.tiempoAcumuladoMs;
    if (t.estatus === "en_ejecucion" && t.ultimoInicioMs) {
      tiempoFinal += ahora - t.ultimoInicioMs;
    }

    const cancelada: Tarea = {
      ...t,
      estatus: "cancelada",
      canceladaPor: uidCancela,
      motivoCancelacion: motivo,
      finalizadaEn: ahora,
      tiempoAcumuladoMs: tiempoFinal,
      ultimoInicioMs: null,
    };

    tx.set(refHistorico, cancelada);
    tx.delete(refActiva);
  });
}

export async function regresarTareaAHistorial(numero: string) {
  const refActiva = doc(db, "tareas_activas", numero);
  const refHistorico = doc(db, "tareas_historico", numero);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(refHistorico);
    if (!snap.exists()) throw new Error("Tarea no encontrada en historial");
    const t = snap.data() as Tarea;

    const regresada: Tarea = {
      ...t,
      estatus: "pendiente",
      finalizadaEn: null,
      finalizadaPor: null,
      canceladaPor: null,
      motivoCancelacion: null,
      ultimoInicioMs: null,
    };

    tx.set(refActiva, regresada);
    tx.delete(refHistorico);
  });
}

// ------------------------------------------------------------
// Historial paginado
// ------------------------------------------------------------
export interface PaginaHistorial {
  items: Tarea[];
  ultimoDoc: any | null;
  hayMas: boolean;
}

export async function obtenerPaginaHistorial(
  ultimoDoc: any | null,
  tamanoPagina = 10
): Promise<PaginaHistorial> {
  const { startAfter } = await import("firebase/firestore");
  const base = collection(db, "tareas_historico");
  const q = ultimoDoc
    ? query(
        base,
        orderBy("numero", "desc"),
        startAfter(ultimoDoc),
        limit(tamanoPagina)
      )
    : query(base, orderBy("numero", "desc"), limit(tamanoPagina));

  const snap = await getDocs(q);
  const items = snap.docs.map((d) => d.data() as Tarea);
  const ultimo = snap.docs[snap.docs.length - 1] ?? null;
  return { items, ultimoDoc: ultimo, hayMas: snap.docs.length === tamanoPagina };
}

// ------------------------------------------------------------
// Incidencias
// ------------------------------------------------------------
export interface DatosNuevaIncidencia {
  titulo: string;
  descripcion: string;
  gravedad: "baja" | "media" | "alta";
  fotoUrl: string | null;
  tareaRelacionada: string | null;
  reportadaPor: string;
}

export async function crearIncidencia(
  datos: DatosNuevaIncidencia
): Promise<string> {
  const configRef = CONFIG_REF();
  const numeroGenerado = await runTransaction(db, async (tx) => {
    const snap = await tx.get(configRef);
    const actual = snap.exists()
      ? (snap.data() as ConfigSistema)
      : CONFIG_INICIAL;
    const siguiente = actual.ultimoNumeroIncidencia + 1;
    tx.set(
      configRef,
      { ...actual, ultimoNumeroIncidencia: siguiente },
      { merge: true }
    );
    return siguiente;
  });

  const numero = numeroIncidencia(numeroGenerado);
  const nueva: Incidencia = {
    numero,
    titulo: datos.titulo,
    descripcion: datos.descripcion,
    gravedad: datos.gravedad,
    fotoUrl: datos.fotoUrl,
    tareaRelacionada: datos.tareaRelacionada,
    reportadaPor: datos.reportadaPor,
    estatus: "abierta",
    creadaEn: Date.now(),
    resueltaEn: null,
    resueltaPor: null,
  };
  await setDoc(doc(db, "incidencias", numero), nueva);
  return numero;
}

export async function actualizarEstatusIncidencia(
  numero: string,
  estatus: "abierta" | "en_revision" | "resuelta",
  uidResuelve?: string
) {
  const ref = doc(db, "incidencias", numero);
  const cambios: Partial<Incidencia> = { estatus };
  if (estatus === "resuelta") {
    cambios.resueltaEn = Date.now();
    cambios.resueltaPor = uidResuelve ?? null;
  }
  await updateDoc(ref, cambios);
}

// ------------------------------------------------------------
// Comida
// ------------------------------------------------------------
export async function iniciarComida(uid: string) {
  const userRef = doc(db, "users", uid);
  const ahora = Date.now();
  const fin = ahora + 30 * 60 * 1000;
  await updateDoc(userRef, {
    estatus: "comida",
    comidaInicio: ahora,
    comidaFin: fin,
  });
}

export async function terminarComida(uid: string) {
  const userRef = doc(db, "users", uid);
  await updateDoc(userRef, {
    estatus: "activo",
    comidaInicio: null,
    comidaFin: null,
  });
}

export async function marcarNoVolvio(uid: string) {
  const userRef = doc(db, "users", uid);
  await updateDoc(userRef, { estatus: "no_volvio" });
}
