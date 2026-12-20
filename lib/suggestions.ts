import raw from "@/data/sugerencias.json";
import mazmorrasRaw from "@/data/mazmorras.json";
import guiasRaw from "@/data/guias.json";

export type Categoria = "equipo" | "nivel" | "logros" | "profesiones" | "reputación";

export type Suggestion = {
  id: string;
  titulo: string;
  categoria: Categoria;
  minutos: number;
  /** 1 = más importante */
  prioridad: number;
  /** Guía de Wowhead u otro enlace (se abre en pestaña nueva) */
  enlace?: string;
  enlaceTexto?: string;
  enlaceSecundario?: string;
  enlaceSecundarioTexto?: string;
  condiciones?: {
    nivelMin?: number;
    nivelMax?: number;
    itemLevelMin?: number;
    itemLevelMax?: number;
    /** Se sugiere solo si el personaje NO tiene este logro completado */
    logroFaltanteId?: number;
    /** Clases (nombre en español o inglés). Vacío = todas */
    clases?: string[];
    /** Especializaciones. Vacío = todas */
    specs?: string[];
  };
};

export type CharacterState = {
  level: number;
  itemLevel: number;
  achievementIds: number[];
  className?: string | null;
  spec?: string | null;
};

export type Mazmorra = {
  nombre: string; nivelMin: number; nivelMax: number; tiempoMin: number; esNueva: boolean; guia: string;
};
type GuiasData = {
  plantillaUrl: string;
  urlEspanol: string;
  clases: Record<string, string>;
  guia: { titulo: string; categoria: Categoria; minutos: number; prioridad: number; nivelMin?: number; nivelMax?: number };
};

export const mazmorras = mazmorrasRaw as Mazmorra[];
const guias = guiasRaw as GuiasData;

const EN_TO_ES: Record<string, string> = {
  warrior: "guerrero", paladin: "paladin", hunter: "cazador", rogue: "picaro", priest: "sacerdote",
  shaman: "chaman", mage: "mago", warlock: "brujo", druid: "druida", "death knight": "caballero de la muerte",
};

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const normClass = (s: string) => EN_TO_ES[norm(s)] ?? norm(s);

/** Todas las fuentes de datos unidas en una sola lista de sugerencias (las mazmorras tienen su propia sección). */
export const suggestions: Suggestion[] = [
  ...(raw as Suggestion[]),
  ...Object.entries(guias.clases).map<Suggestion>(([clase, slug]) => ({
    id: `guia-${slug}`,
    titulo: `Guía de ${clase}: rotación, talentos y estadísticas`,
    categoria: guias.guia.categoria,
    minutos: guias.guia.minutos,
    prioridad: guias.guia.prioridad,
    enlace: guias.plantillaUrl.replace("{slug}", slug),
    enlaceTexto: "Guía en Wowhead",
    enlaceSecundario: guias.urlEspanol,
    enlaceSecundarioTexto: "Guías de clase (Español)",
    condiciones: { nivelMin: guias.guia.nivelMin, nivelMax: guias.guia.nivelMax, clases: [clase] },
  })),
];

export const MIN_DUNGEON_LEVEL = Math.min(...mazmorras.map((m) => m.nivelMin));

/** Mazmorras cuyo rango incluye el nivel del personaje; `cabe` indica si entran en el tiempo disponible. */
export function dungeonsForLevel(level: number, budget: number) {
  return mazmorras
    .filter((m) => level >= m.nivelMin && level <= m.nivelMax)
    .map((m) => ({ ...m, cabe: m.tiempoMin <= budget }))
    .sort((a, b) => Number(b.esNueva) - Number(a.esNueva) || b.nivelMin - a.nivelMin || a.tiempoMin - b.tiempoMin);
}
export function matches(s: Suggestion, c: CharacterState): boolean {
  const k = s.condiciones ?? {};
  if (k.nivelMin !== undefined && c.level < k.nivelMin) return false;
  if (k.nivelMax !== undefined && c.level > k.nivelMax) return false;
  if (k.itemLevelMin !== undefined && c.itemLevel < k.itemLevelMin) return false;
  if (k.itemLevelMax !== undefined && c.itemLevel > k.itemLevelMax) return false;
  if (k.logroFaltanteId !== undefined && c.achievementIds.includes(k.logroFaltanteId)) return false;
  if (k.clases?.length) {
    if (!c.className || !k.clases.map(normClass).includes(normClass(c.className))) return false;
  }
  if (k.specs?.length) {
    if (!c.spec || !k.specs.map(norm).includes(norm(c.spec))) return false;
  }
  return true;
}

/** Arma el plan: ordena por prioridad (y luego por menor duración) y llena el tiempo disponible. */
export function buildPlan(c: CharacterState, budget: number) {
  const sorted = suggestions
    .filter((s) => matches(s, c))
    .sort((a, b) => a.prioridad - b.prioridad || a.minutos - b.minutos);
  const plan: Suggestion[] = [];
  let total = 0;
  for (const s of sorted) {
    if (total + s.minutos <= budget) {
      plan.push(s);
      total += s.minutos;
    }
  }
  return { plan, total };
}
