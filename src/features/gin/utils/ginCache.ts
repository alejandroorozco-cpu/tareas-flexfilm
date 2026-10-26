import { apiGin } from "./ginApi";

interface POIndexData { headers: string[]; rows: (string | number)[][]; ts: number; }
interface POIdx { PR: number; USER: number; CODE: number; DESC: number; PO: number; BUYER: number; VENDOR: number; QTY: number; UOM: number; CURR: number; PRICE: number; ORG: number; }

let poIndexData: POIndexData | null = null;
let poCacheIdx: POIdx | null = null;
let poCacheKey: number | null = null;

export interface GinPOItem {
  ITEM_CODE: string; DESCRIPTION: string; QUANTITY: string;
  REQ_CANCELL: string; VENDOR_NAME: string; ORG_CODE: string; BUYER_NAME: string;
}
export interface GinPOResult {
  success: boolean; items: GinPOItem[];
  vendorName: string; orgCode: string; buyerName: string; fromCache?: boolean;
}

export async function preloadPOIndexGin(force = false): Promise<void> {
  if (!force) {
    if (poIndexData && poIndexData.rows.length > 0) return;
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
    const res = await apiGin<{ success: boolean; headers?: string[]; rows?: (string | number)[][] }>("getCachePOIndex", {});
    if (res.success && res.rows && res.rows.length > 0 && res.headers) {
      poIndexData = { headers: res.headers, rows: res.rows, ts: Date.now() };
      poCacheIdx = null; poCacheKey = null;
      try { sessionStorage.setItem("ffErp_poIndexSession", JSON.stringify(poIndexData)); } catch { /* ignore */ }
    }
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

export function buscarGINPOEnCache(poNumber: string): GinPOResult | null {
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
  const items: GinPOItem[] = [];
  let vendor = "";
  let buyer = "";
  matches.forEach((r) => {
    if (!vendor) vendor = r[iC.VENDOR]?.toString() || "";
    if (!buyer) buyer = r[iC.BUYER]?.toString() || "";
    const k = r[iC.CODE] + "||" + r[iC.DESC] + "||" + r[iC.QTY];
    if (!seen.has(k)) {
      seen.add(k);
      items.push({
        ITEM_CODE: r[iC.CODE]?.toString() || "",
        DESCRIPTION: r[iC.DESC]?.toString() || "",
        QUANTITY: r[iC.QTY]?.toString() || "",
        REQ_CANCELL: r[iC.PR]?.toString() || "",
        VENDOR_NAME: vendor, ORG_CODE: "", BUYER_NAME: buyer,
      });
    }
  });
  if (!items.length) return null;
  return { success: true, items, vendorName: vendor, orgCode: "", buyerName: buyer, fromCache: true };
}