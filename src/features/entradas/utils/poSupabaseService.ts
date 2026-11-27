import { supabase } from "@/lib/supabase";
import { normalizarItem } from "./cacheEntradas";
import type { ItemPO } from "./types";

export interface ResultadoPOSupabase {
  items: ItemPO[];
  po: string;
  buyer: string;
  supplier: string;
  currency: string;
}

export async function buscarPOEnSupabase(poRaw: string): Promise<ResultadoPOSupabase | null> {
  const po = poRaw.trim().toUpperCase();
  if (!po) return null;

  const { data, error } = await supabase
    .from("gin_po_index")
    .select("*")
    .eq("po_number", po);

  if (error || !Array.isArray(data) || data.length === 0) {
    return null;
  }

  const seen = new Set<string>();
  const items: ItemPO[] = [];

  for (const row of data as Array<Record<string, unknown>>) {
    const pr = String(row.req_cancell ?? row.pr ?? "").trim();
    const code = String(row.item_code ?? row.code ?? "").trim();
    const clave = `${pr}||${code}`;
    if (seen.has(clave)) continue;
    seen.add(clave);

    const qtyNum = Number(row.quantity ?? row.qty ?? 0) || 0;
    const buyerVal = String(row.buyer_name ?? row.buyer ?? "").trim();
    const supplierVal = String(row.vendor_name ?? row.supplier ?? "").trim();
    const currencyVal = String(row.pocurr_code ?? row.currency ?? "MXN").trim() || "MXN";

    items.push(
      normalizarItem({
        pr,
        user: String(row.requestor ?? row.user ?? "").trim(),
        code,
        description: String(row.description ?? "").trim(),
        qty: qtyNum,
        originalQty: qtyNum,
        uom: String(row.po_units ?? row.uom ?? "").trim(),
        unitPrice: Number(row.unit_price ?? row.unitPrice ?? 0) || 0,
        currency: currencyVal,
        buyer: buyerVal,
        buyerAsignado: buyerVal,
        supplier: supplierVal,
        po: String(row.po_number ?? row.po ?? po).trim(),
      })
    );
  }

  if (items.length === 0) return null;

  return {
    items,
    po,
    buyer: items[0].buyerAsignado || items[0].buyer,
    supplier: items[0].supplier,
    currency: items[0].currency,
  };
}