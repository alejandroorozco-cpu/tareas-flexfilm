// ============================================================
// Utilidades de numeración legible (TAR-001, INC-001, MONT-01)
// ============================================================

export function pad3(n: number): string {
  return String(n).padStart(3, "0");
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function numeroTarea(n: number): string {
  return "TAR-" + pad3(n);
}

export function numeroIncidencia(n: number): string {
  return "INC-" + pad3(n);
}

export function numeroMontacargas(n: number): string {
  return "MONT-" + pad2(n);
}
