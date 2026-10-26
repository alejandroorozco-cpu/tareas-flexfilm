import { apiStock } from "./gasStock";
import type { InvItem } from "./stockTypes";

const KEY_INV = "ffErp_invCache";
const TTL = 8 * 60 * 60 * 1000;

interface Wrap<T> { ts: number; data: T; }
interface InvCacheData { rows: (string | number | null)[][]; }

function get<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const o = JSON.parse(raw) as Wrap<T>;
    if (Date.now() - o.ts > TTL) { localStorage.removeItem(key); return null; }
    return o.data;
  } catch { return null; }
}

function setCache(key: string, data: unknown): void {
  try { localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data })); } catch { /* lleno */ }
}

export function mapRowInv(r: (string | number | null)[]): InvItem {
  return {
    code: (r[0] ?? "").toString().trim(),
    descripcion: (r[1] ?? "").toString().trim(),
    unidad: (r[2] ?? "").toString().trim(),
    cantidadERP: parseFloat(String(r[3])) || 0,
    locator: (r[4] ?? "").toString().trim(),
    orgCode: (r[5] ?? "").toString().trim(),
    cantidadFisica: r[6] === "" || r[6] === null ? null : parseFloat(String(r[6])),
    rowIndex: Number(r[9]) || 2,
    fechaCaducidad: (r[10] ?? "").toString(),
    estado: (r[11] ?? "").toString().trim(),
    comentariosInv: (r[12] ?? "").toString().trim(),
  };
}

let preloadPromise: Promise<void> | null = null;

export function preloadInventarioStock(force = false): Promise<void> {
  if (!force && preloadPromise) return preloadPromise;
  if (!force && get<InvCacheData>(KEY_INV)) return Promise.resolve();
  preloadPromise = (async () => {
    try {
      const res = await apiStock<{ success: boolean; rows?: (string | number | null)[][] }>("getCacheInventario", {});
      if (res.success && res.rows) setCache(KEY_INV, { rows: res.rows });
    } catch { /* stale */ }
  })();
  return preloadPromise;
}

export function buscarEnCacheInventario(searchTerm: string): InvItem[] | null {
  const c = get<InvCacheData>(KEY_INV);
  if (!c || !c.rows) return null;
  const terms = searchTerm.toUpperCase().split(/[\s,]+/).filter((t) => t.length > 0);
  if (!terms.length) return null;
  return c.rows
    .map(mapRowInv)
    .filter((it) => terms.some((t) =>
      it.code.toUpperCase().includes(t) ||
      it.locator.toUpperCase().includes(t) ||
      it.descripcion.toUpperCase().includes(t)
    ))
    .sort((a, b) => a.locator.localeCompare(b.locator));
}

function mutateRow(rowIndex: number, fn: (r: (string | number | null)[]) => void): void {
  const raw = localStorage.getItem(KEY_INV);
  if (!raw) return;
  try {
    const o = JSON.parse(raw) as Wrap<InvCacheData>;
    if (o && o.data && o.data.rows) {
      const row = o.data.rows.find((r) => Number(r[9]) === rowIndex);
      if (row) { fn(row); localStorage.setItem(KEY_INV, JSON.stringify(o)); }
    }
  } catch { /* ignore */ }
}

export function updateInvCacheLocal(rowIndex: number, newQty: number | null): void {
  mutateRow(rowIndex, (r) => { r[6] = newQty; });
}
export function updateInvExpiryCacheLocal(rowIndex: number, val: string): void {
  mutateRow(rowIndex, (r) => { r[10] = val || ""; });
}
export function updateInvEstadoCacheLocal(rowIndex: number, val: string): void {
  mutateRow(rowIndex, (r) => { r[11] = val || ""; });
}
export function updateInvComentarioCacheLocal(rowIndex: number, val: string): void {
  mutateRow(rowIndex, (r) => { r[12] = val || ""; });
}