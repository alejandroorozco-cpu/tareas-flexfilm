// ============================================================
// Paleta de colores para operadores
// ============================================================

export const PALETA_OPERADORES: string[] = [
  "#ef4444", // rojo
  "#f97316", // naranja
  "#eab308", // amarillo
  "#22c55e", // verde
  "#14b8a6", // teal
  "#3b82f6", // azul
  "#8b5cf6", // violeta
  "#ec4899", // rosa
  "#06b6d4", // cyan
  "#84cc16", // lima
  "#f43f5e", // rose
  "#a855f7", // purple
  "#10b981", // emerald
  "#f59e0b", // amber
  "#6366f1", // indigo
];

/**
 * Devuelve un color de la paleta no usado aún, o rota si ya se usaron todos.
 * @param coloresEnUso colores ya asignados a otros operadores
 */
export function asignarColor(coloresEnUso: string[]): string {
  const libres = PALETA_OPERADORES.filter((c) => !coloresEnUso.includes(c));
  if (libres.length > 0) {
    return libres[Math.floor(Math.random() * libres.length)];
  }
  // Si ya se usaron todos, rota aleatoriamente
  return PALETA_OPERADORES[
    Math.floor(Math.random() * PALETA_OPERADORES.length)
  ];
}

/**
 * Devuelve un color de texto legible sobre un fondo hex dado.
 */
export function textoLegibleSobre(hex: string): string {
  const c = hex.replace("#", "");
  const r = parseInt(c.substring(0, 2), 16);
  const g = parseInt(c.substring(2, 4), 16);
  const b = parseInt(c.substring(4, 6), 16);
  const luminancia = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminancia > 0.6 ? "#0f172a" : "#ffffff";
}
