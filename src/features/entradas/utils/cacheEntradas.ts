import { api } from "./gasClient";
import type { ItemPO, ItemPORaw, POResult } from "./types";

const CACHE_TTL_MS = 8 * 60 * 60 * 1000;
const CACHE_KEYS = {
  ENTRADAS: "ffErp_entradasCache",
  INV: "ffErp_invCache",
};

interface CacheWrap<T> { ts: number; data: T; }

function cacheSet<T>(key: string, data: T): void {
  try { localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data })); } catch { /* lleno */ }
}

function cacheGet<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const obj = JSON.parse(raw) as CacheWrap<T>;
    if (Date.now() - obj.ts > CACHE_TTL_MS) { localStorage.removeItem(key); return null; }
    return obj.data;
  } catch { return null; }
}

export interface EntradasCache { headers: string[]; rows: string[][]; }
export interface InvCache { rows: (string | number | null)[][]; }
export interface POIndexData { headers: string[]; rows: (string | number)[][]; ts: number; }

let poIndexData: POIndexData | null = null;
let poCacheIdx: POIdx | null = null;
let poCacheKey: number | null = null;

interface POIdx {
  PR: number; USER: number; CODE: number; DESC: number; PO: number;
  BUYER: number; VENDOR: number; QTY: number; UOM: number;
  CURR: number; PRICE: number; ORG: number;
}

export async function preloadPOIndex(force = false): Promise<void> {
  if (!force && poIndexData && poIndexData.rows.length > 0) return;
  if (!force) {
    try {
      const raw = sessionStorage.getItem("ffErp_poIndexSession");
      if (raw) {
        const parsed = JSON.parse(raw) as POIndexData;
        if (parsed && parsed.rows && parsed.rows.length > 0) {
          poIndexData = parsed; poCacheIdx = null; poCacheKey = null; return;
        }
      }
    } catch { /* ignore */ }
  }
  try {
    const res = await api<{ success: boolean; headers?: string[]; rows?: (string | number)[][] }>("getCachePOIndex", {});
    if (res.success && res.rows && res.rows.length > 0 && res.headers) {
      poIndexData = { headers: res.headers, rows: res.rows, ts: Date.now() };
      poCacheIdx = null; poCacheKey = null;
      try { sessionStorage.setItem("ffErp_poIndexSession", JSON.stringify(poIndexData)); } catch { /* lleno */ }
    }
  } catch { /* stale */ }
}

export async function preloadEntradas(force = false): Promise<void> {
  if (!force && cacheGet<EntradasCache>(CACHE_KEYS.ENTRADAS)) return;
  try {
    const res = await api<{ success: boolean; headers?: string[]; rows?: string[][] }>("getCacheEntradas", {});
    if (res.success && res.rows && res.headers) cacheSet(CACHE_KEYS.ENTRADAS, { headers: res.headers, rows: res.rows });
  } catch { /* ignore */ }
}

export async function preloadInventario(force = false): Promise<void> {
  if (!force && cacheGet<InvCache>(CACHE_KEYS.INV)) return;
  try {
    const res = await api<{ success: boolean; rows?: (string | number | null)[][] }>("getCacheInventario", {});
    if (res.success && res.rows) cacheSet(CACHE_KEYS.INV, { rows: res.rows });
  } catch { /* ignore */ }
}

function buildPOCacheIndex(headers: string[]): POIdx | null {
  if (!headers || !headers.length) return null;
  const h = headers.map((x) => (x || "").toString().trim().toUpperCase());
  return {
    PR: h.indexOf("REQ_CANCELL"), USER: h.indexOf("REQUESTOR"), CODE: h.indexOf("ITEM_CODE"),
    DESC: h.indexOf("DESCRIPTION"), PO: h.indexOf("PO_NUMBER"), BUYER: h.indexOf("BUYER_NAME"),
    VENDOR: h.indexOf("VENDOR_NAME"), QTY: h.indexOf("QUANTITY"), UOM: h.indexOf("PO_UNITS"),
    CURR: h.indexOf("POCURR_CODE"), PRICE: h.indexOf("UNIT_PRICE"), ORG: h.indexOf("ORG_CODE"),
  };
}

export function normalizarItem(raw: ItemPORaw): ItemPO {
  return {
    pr: raw.pr ?? "", user: raw.user ?? "", code: raw.code ?? "", description: raw.description ?? "",
    qty: Number(raw.qty) || 0, originalQty: Number(raw.originalQty ?? raw.qty) || 0,
    uom: raw.uom ?? "", unitPrice: Number(raw.unitPrice) || 0, currency: raw.currency ?? "MXN",
    buyer: raw.buyer ?? "", buyerAsignado: raw.buyerAsignado ?? raw.buyer ?? "",
    supplier: raw.supplier ?? "", po: raw.po ?? "",
    ubicacion: "", imprimir: "SENCILLA", copies: 1, locSugerida: "", photoBase64: null,
  };
}

export function buscarPOEnCache(poNumber: string): POResult | null {
  if (!poIndexData || !poIndexData.rows.length) return null;
  if (poCacheKey !== poIndexData.ts || !poCacheIdx) {
    poCacheIdx = buildPOCacheIndex(poIndexData.headers);
    poCacheKey = poIndexData.ts;
  }
  if (!poCacheIdx) return null;
  const iC = poCacheIdx;
  const poClean = poNumber.trim().toUpperCase();
  const matches = poIndexData.rows.filter((r) => r[iC.PO]?.toString().toUpperCase().trim() === poClean);
  if (!matches.length) return null;
  const seen = new Set<string>();
  const items: ItemPO[] = [];
  matches.forEach((r) => {
    const k = r[iC.PR] + "||" + r[iC.CODE];
    if (!seen.has(k)) {
      seen.add(k);
      items.push(normalizarItem({
        pr: r[iC.PR]?.toString() || "", user: r[iC.USER]?.toString() || "",
        code: r[iC.CODE]?.toString() || "", description: r[iC.DESC]?.toString() || "",
        qty: Number(r[iC.QTY]) || 0, originalQty: Number(r[iC.QTY]) || 0,
        uom: r[iC.UOM]?.toString() || "", unitPrice: Number(r[iC.PRICE]) || 0,
        currency: r[iC.CURR]?.toString() || "MXN", buyer: r[iC.BUYER]?.toString() || "",
        buyerAsignado: r[iC.BUYER]?.toString() || "", supplier: r[iC.VENDOR]?.toString() || "",
        po: r[iC.PO]?.toString() || poClean,
      }));
    }
  });
  if (!items.length) return null;
  return {
    success: true, items,
    buyer: items[0].buyerAsignado || items[0].buyer,
    supplier: items[0].supplier, currency: items[0].currency, fromCache: true,
  };
}

export function buscarUbicacionPorCodigo(codigo: string): string | null {
  if (!codigo) return null;
  const codeUp = codigo.toString().toUpperCase().trim();
  try {
    const cacheE = cacheGet<EntradasCache>(CACHE_KEYS.ENTRADAS);
    if (cacheE && cacheE.rows) {
      const matches = cacheE.rows.filter((r) =>
        (r[6] || "").toString().toUpperCase().trim() === codeUp && (r[14] || "").toString().trim() !== "");
      if (matches.length > 0) {
        const v = matches[matches.length - 1][14];
        if (v) return v.toString().trim();
      }
    }
  } catch { /* ignore */ }
  try {
    const cacheI = cacheGet<InvCache>(CACHE_KEYS.INV);
    if (cacheI && cacheI.rows) {
      const match = cacheI.rows.find((r) =>
        (r[0] || "").toString().toUpperCase().trim() === codeUp && (r[4] || "").toString().trim() !== "");
      if (match) {
        const v = match[4];
        if (v !== null && v !== undefined) return v.toString().trim();
      }
    }
  } catch { /* ignore */ }
  return null;
}