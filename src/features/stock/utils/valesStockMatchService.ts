import { supabase } from "@/lib/supabase";

export interface ValeCandidatoStock {
  id: number;
  numeroVale: number;
  estado: string;
  solicitante: string;
  area: string;
  linea: string;
  organizacion: string;
  comentarios: string;
  creadoEn: string;
  motivoCoincidencia: string;
  score: number;
  materialesResumen: string[];
}

function normalizar(val: unknown): string {
  return String(val ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

export async function buscarValesRelacionadosParaStock(params: {
  codigo: string;
  descripcion: string;
  referenciaExtra?: string;
}): Promise<ValeCandidatoStock[]> {
  const codeClean = params.codigo.trim().toUpperCase();
  const descNorm = normalizar(params.descripcion);
  const refNorm = normalizar(params.referenciaExtra || "");

  const palabrasDesc = descNorm
    .split(/\s+/)
    .filter((p) => p.length >= 4 && !/^(PARA|WITH|FROM|TIPO|ITEM|MATERIAL)$/.test(p))
    .slice(0, 6);

  const { data, error } = await supabase
    .from("vales_manuales_registros")
    .select("id, numero_vale, nombre_empleado, area, linea, organizacion, estado, comentarios, materiales, creado_en")
    .order("id", { ascending: false })
    .limit(400);

  if (error) throw new Error(error.message);

  const resultados: ValeCandidatoStock[] = [];

  for (const row of (data || []) as Array<Record<string, unknown>>) {
    const materiales = Array.isArray(row["materiales"])
      ? (row["materiales"] as Array<Record<string, unknown>>)
      : [];

    const motivos: string[] = [];
    let score = 0;

    const comNorm = normalizar(row["comentarios"]);

    for (const m of materiales) {
      const mCod = String(m["codigo"] ?? "").trim().toUpperCase();
      const mDescNorm = normalizar(m["descripcion"]);
      const mJustNorm = normalizar(m["justificacion"]);

      if (codeClean && mCod && (mCod === codeClean || mCod.includes(codeClean) || codeClean.includes(mCod))) {
        score += 100;
        motivos.push(`Código: ${mCod}`);
      }

      if (refNorm && (mJustNorm.includes(refNorm) || mDescNorm.includes(refNorm))) {
        score += 60;
        motivos.push(`Referencia (${params.referenciaExtra?.trim()})`);
      }

      if (palabrasDesc.length > 0 && mDescNorm) {
        const coincidencias = palabrasDesc.filter((w) => mDescNorm.includes(w));
        if (coincidencias.length >= 2 || (coincidencias.length === 1 && coincidencias[0].length >= 6)) {
          score += coincidencias.length * 20;
          motivos.push(`Descripción: ${coincidencias.slice(0, 3).join(", ")}`);
        }
      }
    }

    if (refNorm && comNorm.includes(refNorm)) {
      score += 50;
      motivos.push(`Comentario coincide con "${params.referenciaExtra?.trim()}"`);
    }

    if (score > 0) {
      const resumenMat = materiales
        .map((m) => {
          const c = String(m["codigo"] ?? "").trim();
          const d = String(m["descripcion"] ?? "").trim();
          const q = String(m["cantidad"] ?? "");
          const u = String(m["unidad"] ?? "");
          return `${q} ${u} - ${c ? `${c}: ` : ""}${d}`.trim();
        })
        .filter(Boolean);

      resultados.push({
        id: Number(row["id"] ?? 0),
        numeroVale: Number(row["numero_vale"] ?? 0),
        estado: String(row["estado"] ?? "Abierto"),
        solicitante: String(row["nombre_empleado"] ?? ""),
        area: String(row["area"] ?? ""),
        linea: String(row["linea"] ?? ""),
        organizacion: String(row["organizacion"] ?? ""),
        comentarios: String(row["comentarios"] ?? ""),
        creadoEn: String(row["creado_en"] ?? ""),
        motivoCoincidencia: Array.from(new Set(motivos)).join(" · "),
        score,
        materialesResumen: resumenMat,
      });
    }
  }

  return resultados.sort((a, b) => {
    if (a.estado === "Abierto" && b.estado !== "Abierto") return -1;
    if (b.estado === "Abierto" && a.estado !== "Abierto") return 1;
    return b.score - a.score || b.numeroVale - a.numeroVale;
  });
}

export function construirCuerpoCorreoVales(vales: ValeCandidatoStock[]): string {
  const base = typeof window !== "undefined" ? `${window.location.origin}` : "";
  const bloques = vales.map((v) => {
    const enlace = base ? `${base}/supervisor/vales-manuales?vale=${encodeURIComponent(String(v.numeroVale))}` : "";
    const mats = v.materialesResumen.map((line) => `  - ${line}`).join("\n");
    return [
      `Vale #${v.numeroVale} (${v.estado})`,
      `Solicitante: ${v.solicitante} | Área/Línea: ${v.area} / ${v.linea}`,
      `Motivo relación: ${v.motivoCoincidencia}`,
      mats ? `Materiales:\n${mats}` : "",
      enlace ? `Enlace: ${enlace}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  });

  return `Relación de vales manuales para revisión/descuento:\n\n${bloques.join("\n\n----------------------------------------\n\n")}`;
}