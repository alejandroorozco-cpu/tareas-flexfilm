import { api } from "./apiClient";
import { stockSupabaseService } from "./stockSupabaseService";

const CACHE_KEY = "ffErp_invCache";
const CACHE_TTL_MS = 8 * 60 * 60 * 1000;
const MAX_LOCAL_BYTES = 4000000;

interface CacheWrap<T> { ts: number; data: T; }
export interface InvCache { rows: (string | number | null)[][]; }

// Fuente de verdad: memoria. localStorage es solo warm-start opcional.
let memCache: InvCache | null = null;

function cacheGet<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const obj = JSON.parse(raw) as CacheWrap<T>;
    if (Date.now() - obj.ts > CACHE_TTL_MS) { localStorage.removeItem(key); return null; }
    return obj.data;
  } catch { return null; }
}

function cacheSetSafe<T>(key: string, data: T): void {
  try {
    const json = JSON.stringify({ ts: Date.now(), data });
    if (json.length > MAX_LOCAL_BYTES) {
      console.warn("[stock] caché localStorage omitida por tamaño (" + json.length + " bytes). Se usa solo memoria.");
      return;
    }
    localStorage.setItem(key, json);
  } catch (e) {
    console.warn("[stock] no se pudo escribir localStorage:", e);
  }
}

export function getInvCache(): InvCache | null {
  if (memCache) return memCache;
  const local = cacheGet<InvCache>(CACHE_KEY);
  if (local && local.rows) { memCache = local; return local; }
  return null;
}

export function hasInvCache(): boolean {
  return getInvCache() !== null;
}

export function buscarEnCacheInventario(searchTerm: string): (string | number | null)[][] | null {
  const cacheI = getInvCache();
  if (!cacheI || !cacheI.rows) return null;
  const terms = searchTerm.toUpperCase().split(/[\s,]+/).filter(t => t.length > 0);
  return cacheI.rows.filter(item => {
    const code = item[0]?.toString().toUpperCase() || '';
    const loc  = item[4]?.toString().toUpperCase() || '';
    const desc = item[1]?.toString().toUpperCase() || '';
    return terms.some(t => code.includes(t) || loc.includes(t) || desc.includes(t));
  });
}

export async function preloadInventario(force = false): Promise<void> {
  if (!force && getInvCache()) return;
  try {
    // 🔥 AHORA LEEMOS DIRECTO DE SUPABASE CON PAGINACIÓN (evita límite de 1000)
    const PAGE_SIZE = 1000;
    let allItems: Awaited<ReturnType<typeof stockSupabaseService.getAll>> = [];
    let from = 0;
    let hasMore = true;

    while (hasMore) {
      const items = await stockSupabaseService.getRange(from, PAGE_SIZE);
      allItems = [...allItems, ...items];
      hasMore = items.length === PAGE_SIZE;
      from += PAGE_SIZE;
    }
    
    // Convertimos al formato de matriz que espera la caché
    const rows = allItems.map(item => [
      item.code, item.descripcion, item.unidad, item.cantidadERP,
      item.locator, item.orgCode, item.cantidadFisica, '', '', 
      item.rowIndex, item.fechaCaducidad, item.estado, item.comentariosInv
    ]);
    
    memCache = { rows };
    cacheSetSafe(CACHE_KEY, memCache);
  } catch (e) {
    console.warn("[stock] error cargando de Supabase:", e);
  }
}

function mutateRow(rowIndex: number, fn: (row: (string | number | null)[]) => void): void {
  const cacheI = getInvCache();
  if (!cacheI || !cacheI.rows) return;
  const row = cacheI.rows.find(r => r[9] === rowIndex);
  if (!row) return;
  fn(row);
  cacheSetSafe(CACHE_KEY, cacheI);
}

export function updateInvCacheLocal(rowIndex: number, newQty: number | null): void {
  mutateRow(rowIndex, (row) => { row[6] = newQty; });
}

export function updateInvExpiryCacheLocal(rowIndex: number, val: string): void {
  mutateRow(rowIndex, (row) => { row[10] = val || ''; });
}

export function updateInvEstadoCacheLocal(rowIndex: number, val: string): void {
  mutateRow(rowIndex, (row) => { row[11] = val || ''; });
}

export function updateInvComentarioCacheLocal(rowIndex: number, val: string): void {
  mutateRow(rowIndex, (row) => { row[12] = val || ''; });
}