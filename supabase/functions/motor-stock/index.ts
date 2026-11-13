// ============================================================================
// EDGE FUNCTION: motor-stock — v2 (13 nov 2026)
// Motor de stock para tareas-flexfilm. ADITIVO: no toca ningún módulo existente.
// Qué hace en cada corrida (sin que Luis mueva nada):
//   1. Siembra el caché con lo que stock_almacen ya tiene clasificado (0 tokens).
//   2. Busca códigos pendientes (sin familia, vacía o "Otros / Sin clasificar").
//   3. Capa 1 — caché (0 tokens) · Capa 2 — reglas con el criterio de Luis
//      (0 tokens) · Capa 3 — DeepSeek en lotes, solo lo que queda.
//   4. ASIGNACIÓN AUTOMÁTICA DE RESPONSABLE (v2): a cada artículo sin
//      responsable le pone su dueño de aquí en adelante. Solo donde el campo
//      está vacío — NUNCA se toca el responsable que ya está. Con memoria
//      (un código asignado jamás cambia de dueño) y balance de carga (al
//      menos cargado de su zona). WIP (producción) NO se asigna.
//   5. Revisa como Luis: sin responsable, diferencia negativa, físico en 0,
//      zona distinta a la de su familia.
//   6. Propone conteos (motor_stock_propuestas) por zona, según el plan
//      18 nov–18 ene. Nada se asigna solo: se confirma en el panel.
//   7. Deja el reporte en motor_stock_runs.
//
// Secretos (nunca en el repo ni en el frontend):
//   DEEPSEEK_API_KEY  — obligatorio solo para la capa 3. Sin key, el motor
//                       sigue trabajando con caché + reglas y lo reporta.
//   DEEPSEEK_MODEL    — opcional, por defecto "deepseek-chat".
//                       Si DeepSeek marca error de modelo, pon "deepseek-v4-flash".
//   SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los inyecta Supabase solos.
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
  maxPendientesPorCorrida: 100,
  maxDeepseekPorCorrida: 50,
  loteDeepseek: 25,
  confianzaMin: 0.70, // debajo: a revisión humana, NO se aplica
  precioEntradaMillon: 0.28, // USD, deepseek-chat (cache miss)
  precioSalidaMillon: 0.42,
  maxPropuestasPorCorrida: 5,
  maxItemsPorPropuesta: 50,
  maxAsignacionesPorCorrida: 200, // responsables nuevos por corrida
  maxTareasPorCorrida: 200, // tareas de conteo nuevas por corrida
};

// ---------------------------------------------------------------------------
// Taxonomía real de INVENTARIO (leída en vivo el 13 nov 2026: 39 familias).
// familia -> zona modal (la zona donde va esa familia).
// ---------------------------------------------------------------------------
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

// Variantes viejas de nombre -> nombre canónico. El motor siempre escribe el canónico.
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

// Nombres sin acentos ni mayúsculas, para comparar cargas aunque el campo
// venga escrito de formas distintas ("Cesar Castro" vs "César Castro").
export function normalizarNombre(n: string): string {
  return (n ?? "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// ---------------------------------------------------------------------------
// Prefijo de locator -> clave de zona del plan.
// CORREGIDO en v2: la v1 tomaba los 2 primeros segmentos ("SP-G06" -> "SP-G06")
// y casi nada casaba con las zonas del plan ("SP-G"). Ahora la zona es la
// letra del pasillo: SP-G06 -> SP-G, SP-A34 -> SP-A, SP-EL -> SP-EL.
// ---------------------------------------------------------------------------
export function prefijoLocator(locator: string): string {
  const l = (locator ?? "").trim().toUpperCase();
  if (!l) return "SIN LOCATOR";
  if (l.startsWith("SP-EL")) return "SP-EL";
  if (l.startsWith("SP-")) return "SP-" + l.charAt(3);
  if (l.startsWith("ROOM")) return l.split(/\s+/).slice(0, 2).join(" ");
  if (l.startsWith("RMS")) return l.split(/\s+/).slice(0, 2).join(" ");
  return l.split(/[-_\s]/)[0];
}

export interface PersonaPlan {
  nombre: string;
  zonas: string[];
  prioridad: number;
  usuario_id?: string | null; // UID de Firebase: sin él no se le pueden crear tareas
  capacidad_diaria?: number; // artículos que cuenta por día (plan: 40, Víctor 20, Jaziel/Steven 10)
}

// ---------------------------------------------------------------------------
// Orden de conteo del plan 18 nov–18 ene (v3). El piloto (18-20 nov) va
// primero; luego SP-A -> SP-I, SP-EL y resto; el grupo con monta (ROOM 10,
// SP-S, ROOM 9, RMS L10) corre en paralelo. Lo que no está en el plan va al
// final (15).
// ---------------------------------------------------------------------------
const ZONA_ORDEN: Record<string, number> = {
  "MCW": 0, "SP-A": 1, "SP-B": 2, "SP-C": 3, "SP-D": 4, "SP-E": 5,
  "SP-F": 6, "SP-G": 7, "SP-H": 8, "SP-I": 9, "SP-EL": 10, "EL": 10,
  "CO": 11, "INSP": 12, "SP-R": 13,
  "ROOM 10": 14, "SP-S": 14, "ROOM 9": 14, "RMS L10": 14, "RMS L9": 14,
};

export function ordenZona(prefijo: string, locator: string): number {
  const l = (locator ?? "").trim().toUpperCase();
  // Piloto 18-20 nov: SP-G06, SP-G-PISO, SP-A34 y MCW van primero.
  if (l.startsWith("SP-G06") || l.startsWith("SP-G-PISO") || l.startsWith("SP-A34") || prefijo === "MCW") return 0;
  return ZONA_ORDEN[prefijo] ?? 15;
}

// Elige al dueño de un prefijo: entre los que cubren esa zona, el menos
// cargado (carga = artículos que ya tiene como responsable). Empate: el de
// menor prioridad (el orden del plan). Si nadie cubre la zona, el menos
// cargado de todos y sinZona = true (para el reporte).
export function elegirResponsable(
  prefijo: string,
  personas: PersonaPlan[],
  cargas: Map<string, number>,
): { nombre: string; sinZona: boolean } | null {
  if (personas.length === 0) return null;
  const cargaDe = (p: PersonaPlan) => cargas.get(normalizarNombre(p.nombre)) ?? 0;
  const ordenadas = [...personas].sort(
    (a, b) => cargaDe(a) - cargaDe(b) || a.prioridad - b.prioridad,
  );
  const elegible = ordenadas.find((p) => (p.zonas ?? []).includes(prefijo));
  if (elegible) return { nombre: elegible.nombre, sinZona: false };
  return { nombre: ordenadas[0].nombre, sinZona: true };
}

// ---------------------------------------------------------------------------
// Capa 2 — Reglas con el criterio de Luis (decisiones del 11 nov 2026).
// Orden importa: lo específico va antes que lo genérico.
// Cada regla: palabras clave (minúsculas) -> familia.
// "borde" = solo palabras completas (para palabras cortas como nut, led, gas).
// ---------------------------------------------------------------------------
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

export function clasificarPorReglas(descripcion: string): string | null {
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

// ---------------------------------------------------------------------------
// Capa 3 — DeepSeek. El system prompt es FIJO en cada llamada (DeepSeek lo
// cobra como caché después de la primera vez). Solo entran los códigos que
// no resolvieron caché ni reglas, en lotes. Respuesta JSON compacta.
// ---------------------------------------------------------------------------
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

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
function hoyISO(): string {
  return new Date().toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Handler principal
// ---------------------------------------------------------------------------
async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  try {
    // 🔥 Sin validación de token: el cron job de Supabase usa service_role
    const body = await req.json().catch(() => ({}));
    const accion = body.accion ?? "revisar";

    // --- Acción: confirmar propuestas (crea las tareas en tareas_inventario) ---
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
      return new Response(JSON.stringify({ ok: true, creadas, sinUid }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // --- Acción: revisar (la corrida del motor) ---
    const { data: run, error: runErr } = await supabase.from("motor_stock_runs")
      .insert({ estado: "CORRIENDO" }).select("id").single();
    if (runErr || !run) throw new Error(`No se pudo abrir la corrida: ${runErr?.message}`);
    const runId = run.id;
    const contadores = {
      pendientes: 0, porCache: 0, porReglas: 0, porDeepseek: 0, aRevision: 0,
      tokensEntrada: 0, tokensSalida: 0, propuestas: 0,
      asignados: 0, asignadosSinZona: 0,
    };
    const asignadosPorPersona: Record<string, number> = {};
    const aRevision: { code: string; description: string; motivo: string }[] = [];

    // Personas del plan (se usan para asignar y para proponer).
    const { data: personasData } = await supabase.from("motor_stock_personas")
      .select("nombre, zonas, prioridad, usuario_id, capacidad_diaria").eq("activo", true).order("prioridad");
    const personas: PersonaPlan[] = (personasData ?? []) as PersonaPlan[];

    // 1. Siembra el caché con lo ya clasificado (0 tokens, una sola llamada SQL).
    await supabase.rpc("motor_stock_semillar_cache");

    // 2. Pendientes: sin familia, vacía o "Otros / Sin clasificar". Distintos por código.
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

    // 3. Capa 1 — caché (se aplica en un solo lote).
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

    // 4. Capa 2 — reglas.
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

    // 5. Capa 3 — DeepSeek, solo lo que queda y con tope por corrida.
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
    // Lo que quedó fuera del tope también va a revisión.
    for (const it of paraDeepseek.slice(CONFIG.maxDeepseekPorCorrida)) {
      aRevision.push({ code: it.code, description: it.description, motivo: "Fuera del tope de DeepSeek de esta corrida" });
    }
    contadores.aRevision = aRevision.length;

    // 6. ASIGNACIÓN AUTOMÁTICA DE RESPONSABLE (v2).
    //    Dueño de aquí en adelante. Solo donde responsable está vacío;
    //    el que ya está NO se toca (la SQL también lo protege).
    //    WIP (producción) no se asigna: no es del almacén.
    const { data: memoriaData } = await supabase.from("motor_stock_asignaciones").select("code, responsable");
    const memoria = new Map((memoriaData ?? []).map((m) => [m.code, m.responsable as string]));
    // Cargas actuales por persona (normalizadas: "Cesar Castro" = "César Castro").
    const cargas = new Map<string, number>();
    {
      const { data: todosResp } = await supabase.from("stock_almacen").select("responsable").limit(10000);
      for (const r of todosResp ?? []) {
        const n = normalizarNombre(r.responsable ?? "");
        if (n) cargas.set(n, (cargas.get(n) ?? 0) + 1);
      }
    }
    const { data: cands } = await supabase.from("stock_almacen")
      .select("code, locator").or("responsable.is.null,responsable.eq.")
      .not("locator", "ilike", "WIP%").order("locator").limit(CONFIG.maxAsignacionesPorCorrida);
    const vistos = new Set<string>();
    const aAsignar: { code: string; responsable: string; prefijo: string; fuente: string }[] = [];
    for (const c of cands ?? []) {
      if (!c.code || vistos.has(c.code)) continue;
      vistos.add(c.code);
      const prefijo = prefijoLocator(c.locator ?? "");
      const recordado = memoria.get(c.code);
      let dueno: string;
      let sinZona = false;
      let fuente = "motor";
      if (recordado) {
        dueno = recordado;
        fuente = "memoria";
      } else {
        const elegido = elegirResponsable(prefijo, personas, cargas);
        if (!elegido) continue;
        dueno = elegido.nombre;
        sinZona = elegido.sinZona;
        fuente = "motor";
      }
      aAsignar.push({ code: c.code, responsable: dueno, prefijo, fuente });
      cargas.set(normalizarNombre(dueno), (cargas.get(normalizarNombre(dueno)) ?? 0) + 1);
      asignadosPorPersona[dueno] = (asignadosPorPersona[dueno] ?? 0) + 1;
      if (sinZona) contadores.asignadosSinZona++;
    }
    if (aAsignar.length > 0) {
      const { data: n } = await supabase.rpc("motor_stock_asignar", { p_items: aAsignar });
      contadores.asignados = typeof n === "number" ? n : aAsignar.length;
    }

    // 7. Revisión como Luis (todo calculado en la BD, 0 tokens).
    const { data: anomalias } = await supabase.rpc("motor_stock_revision");

    // 8. TAREAS DE CONTEO AUTOMÁTICAS (v3). Ya no son propuestas que alguien
    //    confirma: el motor crea las tareas solo, en tareas_inventario, y cada
    //    quien las ve en "Mi Inventario" -> "Tareas Pendientes".
    //    - La tarea va por ZONA del plan (no por el responsable histórico,
    //      que está regado): SP-F la cuenta Iris, SP-C/SP-I Oscar, ROOM 10
    //      Víctor... Si la zona la comparten varios, va al que tenga la cola
    //      de pendientes más corta, para que el trabajo se reparta conforme
    //      avanzan. Lo nuevo que llega (responsable asignado en ESTA misma
    //      corrida) va primero en su cola. WIP no se cuenta (no es almacén).
    //    - Cada persona trae su trabajo del día puesto: el motor mantiene su
    //      cola de PENDIENTES en su capacidad diaria (40 contadores, 20
    //      Víctor, 10 Jaziel/Steven). Conforme terminan (COMPLETADO), les
    //      pone el siguiente lote. Así se asigna "de acuerdo a como vamos
    //      avanzando": el avance lo marca lo que ya contaron.
    //    - Un código con tarea (cualquier estado, cualquier persona) NO se
    //      vuelve a crear: hoy hay códigos con la misma tarea 4 y 7 veces.
    const tareasPorPersona: Record<string, number> = {};
    const tareasSinUid: string[] = [];
    let tareasCreadas = 0;
    const conUid = personas.filter((p) => p.usuario_id);
    for (const p of personas) if (!p.usuario_id) tareasSinUid.push(p.nombre);
    const pendientesPorUid = new Map<string, number>();
    {
      const { data } = await supabase.from("tareas_inventario").select("usuario_id").eq("estado", "PENDIENTE").limit(10000);
      for (const r of data ?? []) pendientesPorUid.set(r.usuario_id, (pendientesPorUid.get(r.usuario_id) ?? 0) + 1);
    }
    const conTarea = new Set<string>();
    {
      const { data } = await supabase.from("tareas_inventario").select("item_code").limit(10000);
      for (const r of data ?? []) if (r.item_code) conTarea.add(r.item_code);
    }
    // 🔥 Candidatos: todo el stock salvo WIP, salvo con tarea previa, y
    // salvo los que ya se contaron en los últimos 30 días (historial_conteos).
    const { data: codigosContados } = await supabase
      .from("codigos_ya_contados")
      .select("code");
    const yaContados = new Set((codigosContados ?? []).map(c => c.code));

    const { data: todosItems } = await supabase.from("stock_almacen")
      .select("code, description, organization_code, locator")
      .not("locator", "ilike", "WIP%").limit(10000);
    const nuevosEsteRun = new Set(aAsignar.map((a) => a.code));
    // Cargas para repartir las zonas compartidas: cola de pendientes por persona.
    const cargasTareas = new Map<string, number>();
    for (const p of conUid) cargasTareas.set(normalizarNombre(p.nombre), pendientesPorUid.get(p.usuario_id!) ?? 0);
    // Agrupa los candidatos por dueño de zona, en orden de prioridad (lo
    // nuevo primero, luego el orden del plan, luego el locator): así el
    // reparto de una zona compartida sigue el plan y no el orden del fetch.
    const porDueno = new Map<string, { code: string; description: string | null; organization_code: string | null; locator: string | null }[]>();
    const ordenados = (todosItems ?? [])
      .filter((it) => it.code && !conTarea.has(it.code) && !yaContados.has(it.code))
      .sort((a, b) => {
        const na = nuevosEsteRun.has(a.code) ? 0 : 1;
        const nb = nuevosEsteRun.has(b.code) ? 0 : 1;
        if (na !== nb) return na - nb;
        const oa = ordenZona(prefijoLocator(a.locator ?? ""), a.locator ?? "");
        const ob = ordenZona(prefijoLocator(b.locator ?? ""), b.locator ?? "");
        if (oa !== ob) return oa - ob;
        return (a.locator ?? "").localeCompare(b.locator ?? "");
      });
    for (const it of ordenados) {
      const prefijo = prefijoLocator(it.locator ?? "");
      const dueno = elegirResponsable(prefijo, conUid, cargasTareas);
      if (!dueno) continue;
      if (!porDueno.has(dueno.nombre)) porDueno.set(dueno.nombre, []);
      porDueno.get(dueno.nombre)!.push(it);
      // La cola crece con lo que se va a crear: la zona compartida se reparte.
      cargasTareas.set(normalizarNombre(dueno.nombre), (cargasTareas.get(normalizarNombre(dueno.nombre)) ?? 0) + 1);
    }
    for (const p of conUid) {
      if (tareasCreadas >= CONFIG.maxTareasPorCorrida) break;
      const capacidad = p.capacidad_diaria ?? 40;
      const pendientes = pendientesPorUid.get(p.usuario_id!) ?? 0;
      const faltan = capacidad - pendientes;
      if (faltan <= 0) continue;
      const lista = (porDueno.get(p.nombre) ?? [])
        .slice(0, Math.min(faltan, CONFIG.maxTareasPorCorrida - tareasCreadas));
      if (lista.length === 0) continue;
      const filas = lista.map((it) => ({
        usuario_id: p.usuario_id, item_code: it.code,
        item_description: it.description ?? "", organization_code: it.organization_code ?? "",
        estado: "PENDIENTE", creado_por: "motor-stock",
      }));
      const { error } = await supabase.from("tareas_inventario").insert(filas);
      if (error) throw new Error(`No se pudieron crear las tareas de ${p.nombre}: ${error.message}`);
      tareasCreadas += filas.length;
      tareasPorPersona[p.nombre] = filas.length;
    }
    contadores.propuestas = 0; // v3: ya no se crean propuestas, se crean tareas directo

    // 9. Cierra la corrida.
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
      asignados: contadores.asignados,
      asignados_por_persona: asignadosPorPersona,
      asignados_sin_zona: contadores.asignadosSinZona,
      tareas_creadas: tareasCreadas,
      tareas_por_persona: tareasPorPersona,
      tareas_sin_uid: tareasSinUid,
    }).eq("id", runId);

    return new Response(JSON.stringify({
      ok: true, run_id: runId, estado, fecha: hoyISO(),
      resumen: {
        ...contadores, costo_estimado_usd: Number(costo.toFixed(4)),
        asignados_por_persona: asignadosPorPersona, anomalias: anomalias ?? {},
        tareas_creadas: tareasCreadas, tareas_por_persona: tareasPorPersona,
        tareas_sin_uid: tareasSinUid,
      },
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("motor-stock error:", e);
    return new Response(JSON.stringify({ ok: false, error: String((e as Error)?.message ?? e).slice(0, 500) }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
}

if (import.meta.main) {
  Deno.serve(handler);
}
