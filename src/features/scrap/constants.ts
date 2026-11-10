// src/features/scrap/constants.ts
// Constantes del modulo Scrap. Extraidas de PaginaScrap.tsx sin cambios de valores.

import type { DatosRemision, TicketLinea } from "./types";

// Opciones iniciales de transporte (hardcodeadas igual que en el original).
// TODO Fase 2: migrar a tabla scrap_catalogos (Regla de Oro §3).
export const CAJAS_INICIALES: string[] = ["1", "2", "3", "4"];
export const PLACAS_INICIALES: string[] = ["2WP009A", "WC9635C", "WS5041C"];
export const CONDUCTORES_INICIALES: string[] = ["GABRIEL ENRIQUEZ", "ADRIAN OSORIO"];

// Datos por defecto de la remision (identicos al original).
export function crearDatosIniciales(): DatosRemision {
  return {
    fecha: new Date().toLocaleDateString("es-MX"),
    formato: "FO-LOG-005",
    remision_no: "",
    embarcador_nombre: "Flex Américas",
    embarcador_direccion: "De los Ríos 5680 Zona Puerto Industrial, Altamira, Tamaulipas 89603",
    embarcador_clave: "FAM 071113 UD3",
    consignatario_nombre: "Residuos Industriales Mexicanos SA de CV",
    consignatario_direccion: "Vista Boulevard 220 Col. Linda Vista Guadalupe, N.L. C.P. 67130",
    linea_transporte: "Reciclados del puerto",
    caja_no: "1",
    sello_no: "",
    placas_caja: "2WP009A",
    conductor: "GABRIEL ENRIQUEZ",
    visto_bueno_seguridad: "Security Deparment",
    visto_bueno_carga: "MARCOS RANGEL",
    observaciones: "",
    sello_destinatario: "Sello del Destinatario",
  };
}

// Linea vacia inicial para el formulario de tickets.
export function crearLineaVacia(): TicketLinea {
  return {
    id_temp: generarIdTemp(),
    codigo: "",
    descripcion: "",
    cantidad: "",
    unidad: "EA",
    peso_neto: "",
    peso_bruto: "",
    ticket_no: "",
  };
}

// ID temporal para keys de React. crypto.randomUUID con fallback.
export function generarIdTemp(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return Date.now().toString();
}
