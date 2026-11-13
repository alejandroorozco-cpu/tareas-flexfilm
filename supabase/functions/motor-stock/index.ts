// ============================================================================
// EDGE FUNCTION: motor-stock (Sin validación de token para pruebas internas)
// ============================================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const DEEPSEEK_API_KEY = Deno.env.get("DEEPSEEK_API_KEY") ?? "";
const DEEPSEEK_MODEL = Deno.env.get("DEEPSEEK_MODEL") ?? "deepseek-chat";
const DEEPSEEK_URL = "https://api.deepseek.com/chat/completions";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS, PUT, DELETE",
};

const CONFIG = {
  maxPendientesPorCorrida: 500,
  maxDeepseekPorCorrida: 200,
  loteDeepseek: 25,
  confianzaMin: 0.70,
  precioEntradaMillon: 0.28,
  precioSalidaMillon: 0.42,
  maxPropuestasPorCorrida: 5,
  maxItemsPorPropuesta: 50,
};

const TAXONOMIA: Record<string, string> = {
  "Bandas de transmisión": "ALMACÉN PRINCIPAL - PARED (BANDAS)",
  "EPP / Vestuario": "ALMACÉN PRINCIPAL - PASILLO G",
  "Lubricantes / Químicos": "BODEGA QUÍMICOS Y LUBRICANTES",
  "Gases / Líquidos industriales": "ZONA DE GASES (EXTERIOR)",
  "Empaque / Expedición": "ZONA PACKING / ADMINISTRATIVA",
  "Materia Prima (Film / Resina)": "PATIO / PLANTA DE PRODUCCION",
  "Filtros": "ALMACÉN PRINCIPAL - PASILLO E",
  "Estructuras / Mobiliario": "ALMACÉN PRINCIPAL - PASILLO G",
  "Cables / Conectores": "BODEGA EL (ELECTRÓNICA)",
  "Motores / Movimiento": "BODEGA ROOM 9 + SP-S",
  "Componentes eléctricos": "BODEGA EL (ELECTRÓNICA)",
  "Sensores / Visión artificial": "BODEGA EL (ELECTRÓNICA)",
  "Sellos / Empaques mecánicos": "ALMACÉN PRINCIPAL - PASILLO E",
  "Válvulas": "ALMACÉN PRINCIPAL - PASILLO C",
  "Tornillería / Fijación": "ALMACÉN PRINCIPAL - GAVETAS CO",
  "Tuberías / Conexiones": "ALMACÉN PRINCIPAL - PASILLO E",
  "Repuestos generales de máquina": "BODEGA ROOM 10 + SP-R",
  "Controles / PLC / Electrónica": "BODEGA EL (ELECTRÓNICA)",
  "Instrumentos / Medición": "ALMACÉN PRINCIPAL - PASILLO C",
  "Herramientas": "CUARTO DE HERRAMIENTA (PASILLO A)",
  "Rodamientos": "ALMACÉN PRINCIPAL - GAVETAS SP-I",
  "Neumática / Vacío": "ALMACÉN PRINCIPAL - PASILLO C",
  "Heaters / Resistencias de calor": "ALMACÉN PRINCIPAL - PASILLO B",
  "Transmisión mecánica": "ALMACÉN PRINCIPAL - PASILLO F",
  "Refacciones de máquina específica": "BODEGA RMS L10",
  "Abanicos / Ventiladores": "ALMACÉN PRINCIPAL - PASILLO G",
  "Impresión / Oficina": "ZONA PACKING / ADMINISTRATIVA",
  "Iluminación": "BODEGA EL (ELECTRÓNICA)",
  "Servicios / Sin material físico": "N/A — NO APLICA",
  "Hidráulica": "ALMACÉN PRINCIPAL - PASILLO D",
  "Limpieza / Institucional": "BODEGA QUÍMICOS Y LUBRICANTES",
  "Pinturas / Recubrimientos": "BODEGA QUÍMICOS (GABINETE INFLAMABLE)",
  "Bombas": "ALMACÉN PRINCIPAL - PASILLO D",
  "REFACCIONES ESPECIALES DE MÁQUINAS (RMS)": "BODEGA RMS L10",
  "Cuchillas / Abrasivos": "ALMACÉN PRINCIPAL - PASILLO E",
  "Otros / Sin clasificar": "ALMACÉN PRINCIPAL - INSPECCIÓN",
};

const NORMALIZAR: Record<string, string> = {
  "MATERIA PRIMA (FILM / RESINA PET)": "Materia Prima (Film / Resina)",
  "EPP / Seguridad y Vestuario": "EPP / Vestuario",
  "REFACCIONES ESPECIALES DE MÁQUINA": "REFACCIONES ESPECIALES DE MÁQUINAS (RMS)",
};

function normalizarFamilia(f: string): string {
  const t = (f ?? "").trim();
  return NORMALIZAR[t] ?? t;
}
function zonaDe(familia: string): string {
  return TAXONOMIA[normalizarFamilia(familia)] ?? "ALMACÉN PRINCIPAL - INSPECCIÓN";
}

interface Regla { claves: string[]; familia: string; borde?: boolean }
const REGLAS: Regla[] = [
  { claves: ["latex glove", "guante"], familia: "EPP / Vestuario" },
  { claves: ["casco", "chaleco", "goggles", "mascarilla", "arnés", "arnes"], familia: "EPP / Vestuario" },
  { claves: ["llave de paso", "llave esferica", "llave esférica"], familia: "Válvulas" },
  { claves: ["flexometro", "flexómetro", "cinta metrica", "cinta métrica"], familia: "Herramientas" },
  { claves: ["waterproofing tape", "impermeabilizante", "fester"], familia: "Lubricantes / Químicos" },
  { claves: ["endfitment", "bopp tape"], familia: "Empaque / Expedición" },
  { claves: ["load cell", "celda de carga"], familia: "Instrumentos / Medición" },
  { claves: ["heating cartr", "heater", "calefactor"], familia: "Heaters / Resistencias de calor" },
  { claves: ["drive cliq cable", "cable"], familia: "Cables / Conectores" },
  { claves: ["mechanical seal", "sello mec"], familia: "Sellos / Empaques mecánicos" },
  { claves: ["rtd", "signal converter", "convertidor"], familia: "Instrumentos / Medición" },
  { claves: ["breaker", "breacker", "moeller", "moeler", "pkzm", "interruptor", "contactor", "double contact"], familia: "Componentes eléctricos" },
  { claves: ["olfa cutter", "cutter", "cortador"], familia: "Herramientas" },
  { claves: ["blade", "navaja", "wire cup brush", "cepillo"], familia: "Cuchillas / Abrasivos" },
  { claves: ["tuerca union", "union pvc"], familia: "Tuberías / Conexiones" },
  { claves: ["bare film", "cpp film", "metalized", "pet film", "polyester film", " film"], familia: "Materia Prima (Film / Resina)" },
  { claves: ["pressing pliers", "plier", "pinza", "wrench", "llave"], familia: "Herramientas" },
  { claves: ["valve", "válvula", "valvula"], familia: "Válvulas" },
  { claves: ["photoeye", "fotocelda", "sensor"], familia: "Sensores / Visión artificial" },
  { claves: ["filter", "filtro"], familia: "Filtros" },
  { claves: ["tubo", "tuberia", "tubería", "pipe", "codo", "cople", "pvc"], familia: "Tuberías / Conexiones" },
  { claves: ["pump", "bomba"], familia: "Bombas" },
  { claves: ["bearing", "rodamiento", "balero"], familia: "Rodamientos" },
  { claves: ["belt", "banda"], familia: "Bandas de transmisión" },
  { claves: ["sprocket", "gear", "engrane", "reductor", "cadena"], familia: "Transmisión mecánica" },
  { claves: ["lámpara", "lampara", "foco", "ilumin"], familia: "Iluminación" },
  { claves: ["led"], familia: "Iluminación", borde: true },
  { claves: ["aceite", "grasa", "lubricante", "solvente", "omala"], familia: "Lubricantes / Químicos" },
  { claves: ["detergente", "jabón", "jabon", "desinfectante"], familia: "Limpieza / Institucional" },
  { claves: ["tape", "cinta"], familia: "Empaque / Expedición" },
  { claves: ["tarima", "pallet", "cartón", "carton", "empaque"], familia: "Empaque / Expedición" },
  { claves: ["motor", "servo"], familia: "Motores / Movimiento" },
  { claves: ["plc", "controlador", "variador", "inverter", "drive"], familia: "Controles / PLC / Electrónica" },
  { claves: ["ventilador", "abanico", "extractor", " fan"], familia: "Abanicos / Ventiladores" },
  { claves: ["pintura", "recubrimiento"], familia: "Pinturas / Recubrimientos" },
  { claves: ["oxígeno", "oxigeno", "nitrógeno", "nitrogeno", "argón", "argon"], familia: "Gases / Líquidos industriales" },
  { claves: ["gas"], familia: "Gases / Líquidos industriales", borde: true },
  { claves: ["hidr"], familia: "Hidráulica" },
  { claves: ["neumat", "pneumat", "vacío", "vacio", "ventosa"], familia: "Neumática / Vacío" },
  { claves: ["manometro", "manómetro", "termometro", "termómetro", "medidor", "transmisor", "transmitter"], familia: "Instrumentos / Medición" },
  { claves: ["tinta", "toner", "oficina", "papel"], familia: "Impresión / Oficina" },
  { claves: ["silla", "mesa", "escritorio", "mueble", "estante", "rack"], familia: "Estructuras / Mobiliario" },
  { claves: ["tornillo", "tuerca", "perno", "arandela", "screw", "washer"], familia: "Tornillería / Fijación" },
  { claves: ["bolt", "nut"], familia: "Tornillería / Fijación", borde: true },
  { claves: ["sello"], familia: "Sellos / Empaques mecánicos" },
];

function clasificarPorReglas(descripcion: string): string | null {
  const d = ` ${(descripcion ?? "").toLowerCase()} `;
  for (const r of REGLAS) {
    for (const c of r.claves) {
      if (r.borde) {
        const re = new RegExp(`\\b${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
        if (re.test(d)) return r.familia;
      } else if (d.includes(c)) {
        return r.familia;
      }
    }
  }
  return null;
}

const SYSTEM_PROMPT = [
  "Eres el clasificador del almacén de Flex Film. Clasifica cada artículo en UNA familia de la lista y nada más.",
  "Familias válidas (familia -> zona):",
  ...Object.entries(TAXONOMIA).map(([f, z]) => `- ${f} -> ${z}`),
  "Criterio de Luis (manda sobre la intuición): los guantes van a EPP / Vestuario aunque digan sellos; el cortador OLFA es Herramientas, su hoja es Cuchillas / Abrasivos; la cinta BOPP y los endfitments son Empaque / Expedición; el film CPP/PET es Materia Prima (Film / Resina); la tuerca unión de PVC es Tuberías / Conexiones; la celda de carga es Instrumentos / Medición; el cartucho calefactor es Heaters; el cable es Cables / Conectores.",
  "Responde SOLO este JSON, sin texto extra: {\"resultados\": [{\"code\": \"...\", \"familia\": \"...\", \"confianza\": 0.0-1.0}]}.",
  "Si no estás seguro, usa \"Otros / Sin clasificar\" con confianza baja. No inventes familias fuera de la lista.",
].join("\n");

interface ItemPendiente { code: string; description: string }
interface Clasificacion { code: string; familia: string; confianza: number; fuente: string }

async function clasificarConDeepSeek(
  items: ItemPendiente[],
): Promise<{ resultados: Clasificacion[]; tokensEntrada: number; tokensSalida: number }> {
  const resultados: Clasificacion[] = [];
  let tokensEntrada = 0;
  let tokensSalida = 0;
  for (let i = 0; i < items.length; i += CONFIG.loteDeepseek) {
    const lote = items.slice(i, i + CONFIG.loteDeepseek);
    const resp = await fetch(DEEPSEEK_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${DEEPSEEK_API_KEY}`,
      },
      body: JSON.stringify({
        model: DEEPSEEK_MODEL,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: JSON.stringify(lote) },
        ],
      }),
    });
    if (!resp.ok) {
      const txt = await resp.text();
      throw new Error(`DeepSeek ${resp.status}: ${txt.slice(0, 300)}`);
    }
    const data = await resp.json();
    tokensEntrada += data.usage?.prompt_tokens ?? 0;
    tokensSalida += data.usage?.completion_tokens ?? 0;
    const contenido = data.choices?.[0]?.message?.content ?? "{}";
    let parsed: { resultados?: { code: string; familia: string; confianza: number }[] } = {};
    try { parsed = JSON.parse(contenido); } catch { parsed = {}; }
    for (const r of parsed.resultados ?? []) {
      const familia = normalizarFamilia(r.familia ?? "");
      if (!familia || !(familia in TAXONOMIA)) continue;
      resultados.push({ code: r.code, familia, confianza: Number(r.confianza ?? 0), fuente: "deepseek" });
    }
  }
  return { resultados, tokensEntrada, tokensSalida };
}

function prefijoLocator(locator: string): string {
  const l = (locator ?? "").trim().toUpperCase();
  if (!l) return "SIN LOCATOR";
  if (l.startsWith("SP-")) return l.split("-").slice(0, 2).join("-");
  if (l.startsWith("ROOM")) return l.split(/\s+/).slice(0, 2).join(" ");
  if (l.startsWith("RMS")) return l.split(/\s+/).slice(0, 2).join(" ");
  return l.split(/[-\s]/)[0];
}

function hoyISO(): string {
  return new Date().toISOString().slice(0, 10);
}

Deno.serve(async (req) => {
  // 🔥 Manejar preflight OPTIONS
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  try {
    // 🔥 QUITAMOS LA VALIDACIÓN DE TOKEN (para pruebas internas)
    // En producción se debe reactivar y usar el token de Firebase.

    const body = await req.json().catch(() => ({}));
    const accion = body.accion ?? "revisar";

    if (accion === "confirmar") {
      const ids: number[] = body.propuesta_ids ?? [];
      let creadas = 0;
      const sinUid: string[] = [];
      for (const id of ids) {
        const { data: prop } = await supabase.from("motor_stock_propuestas")
          .select("*").eq("id", id).eq("estado", "PROPUESTA").single();
        if (!prop) continue;
        const { data: persona } = await supabase.from("motor_stock_personas")
          .select("usuario_id").eq("nombre", prop.persona_sugerida).single();
        if (!persona?.usuario_id) { sinUid.push(prop.persona_sugerida); continue; }
        const codes: string[] = prop.item_codes ?? [];
        if (codes.length === 0) continue;
        const { data: items } = await supabase.from("stock_almacen")
          .select("code, description, organization_code").in("code", codes);
        const filas = (items ?? []).map((it) => ({
          usuario_id: persona.usuario_id,
          item_code: it.code,
          item_description: it.description ?? "",
          organization_code: it.organization_code ?? "",
          estado: "PENDIENTE",
          creado_por: "motor-stock",
        }));
        if (filas.length > 0) {
          const { error } = await supabase.from("tareas_inventario").insert(filas);
          if (error) throw new Error(`No se pudieron crear las tareas: ${error.message}`);
        }
        await supabase.from("motor_stock_propuestas").update({ estado: "CREADA", resuelta_at: new Date().toISOString() }).eq("id", id);
        creadas++;
      }
      return new Response(JSON.stringify({ ok: true, creadas, sinUid }), { 
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } 
      });
    }

    const { data: run, error: runErr } = await supabase.from("motor_stock_runs")
      .insert({ estado: "CORRIENDO" }).select("id").single();
    if (runErr || !run) throw new Error(`No se pudo abrir la corrida: ${runErr?.message}`);
    const runId = run.id;
    const contadores = { pendientes: 0, porCache: 0, porReglas: 0, porDeepseek: 0, aRevision: 0, tokensEntrada: 0, tokensSalida: 0, propuestas: 0 };
    const aRevision: { code: string; description: string; motivo: string }[] = [];

    await supabase.rpc("motor_stock_semillar_cache");

    const pendientesMap = new Map<string, string>();
    const q1 = await supabase.from("stock_almacen").select("code, description")
      .or("familia.is.null,familia.eq.").limit(CONFIG.maxPendientesPorCorrida);
    const q2 = await supabase.from("stock_almacen").select("code, description")
      .eq("familia", "Otros / Sin clasificar").limit(CONFIG.maxPendientesPorCorrida);
    for (const r of [...(q1.data ?? []), ...(q2.data ?? [])]) {
      if (r.code && !pendientesMap.has(r.code)) pendientesMap.set(r.code, r.description ?? "");
    }
    const pendientes: ItemPendiente[] = [...pendientesMap.entries()]
      .slice(0, CONFIG.maxPendientesPorCorrida)
      .map(([code, description]) => ({ code, description }));
    contadores.pendientes = pendientes.length;

    const sinCache: ItemPendiente[] = [];
    const porCacheAplicar: Clasificacion[] = [];
    for (let i = 0; i < pendientes.length; i += 100) {
      const lote = pendientes.slice(i, i + 100);
      const { data } = await supabase.from("clasificacion_cache")
        .select("code, familia, zona").in("code", lote.map((x) => x.code));
      const porCodigo = new Map((data ?? []).map((c) => [c.code, c]));
      for (const it of lote) {
        const hit = porCodigo.get(it.code);
        if (hit) {
          porCacheAplicar.push({ code: it.code, familia: normalizarFamilia(hit.familia), confianza: 1, fuente: "cache" });
        } else sinCache.push(it);
      }
    }
    if (porCacheAplicar.length > 0) {
      await supabase.rpc("motor_stock_aplicar", {
        p_items: porCacheAplicar.map((r) => ({ code: r.code, familia: r.familia, zona: zonaDe(r.familia), confianza: r.confianza, fuente: r.fuente })),
      });
      contadores.porCache = porCacheAplicar.length;
    }

    const paraDeepseek: ItemPendiente[] = [];
    const porReglas: Clasificacion[] = [];
    for (const it of sinCache) {
      const familia = clasificarPorReglas(it.description);
      if (familia) {
        porReglas.push({ code: it.code, familia, confianza: 0.95, fuente: "regla" });
      } else paraDeepseek.push(it);
    }
    if (porReglas.length > 0) {
      await supabase.rpc("motor_stock_aplicar", {
        p_items: porReglas.map((r) => ({ code: r.code, familia: r.familia, zona: zonaDe(r.familia), confianza: r.confianza, fuente: r.fuente })),
      });
      contadores.porReglas = porReglas.length;
    }

    const aDeepseek = paraDeepseek.slice(0, CONFIG.maxDeepseekPorCorrida);
    if (aDeepseek.length > 0) {
      if (!DEEPSEEK_API_KEY) {
        for (const it of aDeepseek) aRevision.push({ code: it.code, description: it.description, motivo: "Sin key de DeepSeek: ni caché ni reglas lo resolvieron" });
      } else {
        const { resultados, tokensEntrada, tokensSalida } = await clasificarConDeepSeek(aDeepseek);
        contadores.tokensEntrada = tokensEntrada;
        contadores.tokensSalida = tokensSalida;
        const porCodigo = new Map(resultados.map((r) => [r.code, r]));
        const aplicar: Clasificacion[] = [];
        for (const it of aDeepseek) {
          const r = porCodigo.get(it.code);
          if (r && r.confianza >= CONFIG.confianzaMin) {
            aplicar.push(r);
          } else {
            aRevision.push({ code: it.code, description: it.description, motivo: r ? `Confianza baja (${r.confianza})` : "DeepSeek no lo clasificó" });
          }
        }
        if (aplicar.length > 0) {
          await supabase.rpc("motor_stock_aplicar", {
            p_items: aplicar.map((r) => ({ code: r.code, familia: r.familia, zona: zonaDe(r.familia), confianza: r.confianza, fuente: r.fuente })),
          });
          contadores.porDeepseek = aplicar.length;
        }
      }
    }
    for (const it of paraDeepseek.slice(CONFIG.maxDeepseekPorCorrida)) {
      aRevision.push({ code: it.code, description: it.description, motivo: "Fuera del tope de DeepSeek de esta corrida" });
    }
    contadores.aRevision = aRevision.length;

    const { data: anomalias } = await supabase.rpc("motor_stock_revision");

    const { data: sinResp } = await supabase.from("stock_almacen")
      .select("code, locator").or("responsable.is.null,responsable.eq.").limit(500);
    const grupos = new Map<string, string[]>();
    for (const r of sinResp ?? []) {
      const p = prefijoLocator(r.locator);
      if (!grupos.has(p)) grupos.set(p, []);
      if ((grupos.get(p) ?? []).length < CONFIG.maxItemsPorPropuesta) grupos.get(p)!.push(r.code);
    }
    const top = [...grupos.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, CONFIG.maxPropuestasPorCorrida);
    const { data: personas } = await supabase.from("motor_stock_personas")
      .select("nombre, zonas, prioridad").eq("activo", true).order("prioridad");
    for (const [zona, codes] of top) {
      const persona = (personas ?? []).find((p) => (p.zonas ?? []).includes(zona));
      if (!persona) continue;
      const { data: existe } = await supabase.from("motor_stock_propuestas")
        .select("id").eq("zona", zona).eq("persona_sugerida", persona.nombre).eq("estado", "PROPUESTA").limit(1);
      if (existe && existe.length > 0) continue;
      const { error } = await supabase.from("motor_stock_propuestas").insert({
        run_id: runId, tipo: "conteo", zona, persona_sugerida: persona.nombre,
        item_codes: codes, cantidad_items: codes.length,
        motivo: `${codes.length} artículos sin responsable en ${zona}.`,
      });
      if (!error) contadores.propuestas++;
    }

    const costo = (contadores.tokensEntrada * CONFIG.precioEntradaMillon + contadores.tokensSalida * CONFIG.precioSalidaMillon) / 1_000_000;
    const estado = contadores.aRevision > 0 ? "PARCIAL" : "OK";
    await supabase.from("motor_stock_runs").update({
      terminado_at: new Date().toISOString(), estado,
      pendientes: contadores.pendientes, por_cache: contadores.porCache,
      por_reglas: contadores.porReglas, por_deepseek: contadores.porDeepseek,
      a_revision: contadores.aRevision, tokens_entrada: contadores.tokensEntrada,
      tokens_salida: contadores.tokensSalida, costo_estimado_usd: costo,
      anomalias: { ...(anomalias ?? {}), revision_manual: aRevision.slice(0, 50) },
      propuestas_creadas: contadores.propuestas,
    }).eq("id", runId);

    return new Response(JSON.stringify({
      ok: true, run_id: runId, estado, fecha: hoyISO(),
      resumen: { ...contadores, costo_estimado_usd: Number(costo.toFixed(4)), anomalias: anomalias ?? {} },
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("motor-stock error:", e);
    return new Response(JSON.stringify({ ok: false, error: String((e as Error)?.message ?? e).slice(0, 500) }), { 
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } 
    });
  }
});