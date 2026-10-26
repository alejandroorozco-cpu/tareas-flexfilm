const CACHE_KEY_ENTRADAS = "ffErp_entradasCache";
const CACHE_TTL_MS = 8 * 60 * 60 * 1000;

interface CacheWrap<T> { ts: number; data: T; }
interface EntradasCacheData { headers: string[]; rows: string[][]; }

function cacheGet<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const obj = JSON.parse(raw) as CacheWrap<T>;
    if (Date.now() - obj.ts > CACHE_TTL_MS) { localStorage.removeItem(key); return null; }
    return obj.data;
  } catch { return null; }
}

export interface ResultadoCache { headers: string[]; rows: string[][]; }

export function buscarEnCacheEntradas(termino: string, colIndex: string): ResultadoCache | null {
  const cacheE = cacheGet<EntradasCacheData>(CACHE_KEY_ENTRADAS);
  if (!cacheE || !cacheE.rows) return null;
  const term = termino.toString().toLowerCase().trim();
  const col = parseInt(colIndex, 10);
  const rows = cacheE.rows.filter(
    (row) => row.length > col && (row[col] || "").toString().toLowerCase().trim().includes(term)
  );
  return { headers: cacheE.headers, rows };
}

export interface CambiosCache {
  gateEntry?: string;
  gin?: string;
  ubicacion?: string;
  comentarios?: string;
  elaboradoPor?: string;
}

export function updateEntradasCacheLocal(entryId: string, cambios: CambiosCache): void {
  const raw = localStorage.getItem(CACHE_KEY_ENTRADAS);
  if (!raw) return;
  try {
    const obj = JSON.parse(raw) as CacheWrap<EntradasCacheData>;
    if (obj && obj.data && obj.data.rows) {
      const row = obj.data.rows.find((r) => r[18] === entryId);
      if (row) {
        if (cambios.gateEntry !== undefined) row[10] = (cambios.gateEntry || "").toUpperCase();
        if (cambios.gin !== undefined) row[11] = (cambios.gin || "").toUpperCase();
        if (cambios.ubicacion !== undefined) row[14] = (cambios.ubicacion || "").toUpperCase();
        if (cambios.comentarios !== undefined) row[15] = (cambios.comentarios || "").toUpperCase();
        if (cambios.elaboradoPor !== undefined) row[16] = cambios.elaboradoPor;
        localStorage.setItem(CACHE_KEY_ENTRADAS, JSON.stringify(obj));
      }
    }
  } catch { /* ignore */ }
}

export function deleteEntradasCacheLocal(entryId: string): void {
  const raw = localStorage.getItem(CACHE_KEY_ENTRADAS);
  if (!raw) return;
  try {
    const obj = JSON.parse(raw) as CacheWrap<EntradasCacheData>;
    if (obj && obj.data && obj.data.rows) {
      obj.data.rows = obj.data.rows.filter((r) => r[18] !== entryId);
      localStorage.setItem(CACHE_KEY_ENTRADAS, JSON.stringify(obj));
    }
  } catch { /* ignore */ }
}