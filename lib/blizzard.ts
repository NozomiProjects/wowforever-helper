const region = () => process.env.BATTLENET_REGION ?? "us";
const namespace = () => process.env.BATTLENET_NAMESPACE ?? "profile-forever-us";
const staticNamespace = () => process.env.BATTLENET_STATIC_NAMESPACE ?? "static-forever-us";
const locale = () => process.env.BATTLENET_LOCALE ?? "es_MX";

export const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";
export const redirectUri = () => `${appUrl()}/api/auth/callback/battlenet`;
export const oauthHost = () => (region() === "cn" ? "https://oauth.battlenet.com.cn" : "https://oauth.battle.net");

type BnetOpts = { namespace?: string; revalidate?: number };

export async function bnet<T = any>(path: string, token: string, opts: BnetOpts = {}): Promise<T> {
  const url = `https://${region()}.api.blizzard.com${path}?namespace=${opts.namespace ?? namespace()}&locale=${locale()}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    ...(opts.revalidate ? { next: { revalidate: opts.revalidate } } : { cache: "no-store" as const }),
  });
  if (!res.ok) throw new Error(`Blizzard API ${res.status} en ${path}`);
  return res.json();
}

/**
 * Slug de personaje en WoW: Forever: `{nombre}-{apellido}` en minúsculas.
 * Prioriza `character.href` (último segmento del path); si no existe, usa name + surname.
 */
export function characterSlug(c: { name?: string; surname?: string; character?: { href?: string }; key?: { href?: string }; href?: string }): string {
  const href = c.character?.href ?? c.key?.href ?? c.href;
  if (href) {
    try {
      const last = new URL(href).pathname.split("/").filter(Boolean).pop();
      if (last) return decodeURIComponent(last).toLowerCase();
    } catch {}
  }
  return [c.name, c.surname].filter(Boolean).join("-").toLowerCase();
}

export const encodeSlug = (s: string) => encodeURIComponent(s.toLowerCase());
export const characterPath = (slug: string) => `/profile/wow/character/${encodeSlug(decodeURIComponent(slug))}`;

/**
 * Item level: usa el valor de la API; si viene vacío o en 0, promedia el `level.value`
 * de los ítems equipados excluyendo camisa y tabardo.
 */
export function resolveItemLevel(profile: any, equippedItems: any[]): number {
  const api = Number(profile?.equipped_item_level) || Number(profile?.average_item_level) || 0;
  if (api > 0) return api;
  const levels = equippedItems
    .filter((i) => !["SHIRT", "TABARD"].includes(String(i.slot?.type ?? "").toUpperCase()))
    .map((i) => Number(i.level?.value) || 0)
    .filter((n) => n > 0);
  return levels.length ? Math.round(levels.reduce((a, b) => a + b, 0) / levels.length) : 0;
}

/* ------------------------------ Especialización y talentos ------------------------------ */

export type Talent = {
  id: number | null;
  name: string;
  rank: number;
  description: string | null;
  spellId: number | null;
  /** URL del ícono (o el fallback de signo de pregunta) */
  icon: string;
};
export type TalentTree = { name: string; points: number | null; isActive: boolean; talents: Talent[] };
export type Specs = { active: string | null; trees: TalentTree[]; pvp: Talent[] };

const toTalent = (t: any): Talent => {
  const tt = t.tooltip ?? t; // los loadouts usan `tooltip`
  return {
    id: tt.talent?.id ?? t.id ?? null,
    name: tt.talent?.name ?? tt.spell_tooltip?.spell?.name ?? t.name ?? "Talento",
    rank: t.talent_rank ?? t.rank ?? 1,
    description: tt.spell_tooltip?.description ?? null,
    spellId: tt.spell_tooltip?.spell?.id ?? null,
    icon: FALLBACK_ICON,
  };
};

export const FALLBACK_ICON = "https://render.worldofwarcraft.com/us/icons/56/inv_misc_questionmark.jpg";

/** Caché en memoria del proceso: spellId -> URL del ícono (o null si falló). */
const iconCache = new Map<number, Promise<string | null>>();

function spellIcon(spellId: number, token: string): Promise<string | null> {
  let p = iconCache.get(spellId);
  if (!p) {
    p = bnet(`/data/wow/media/spell/${spellId}`, token, { namespace: staticNamespace(), revalidate: 86400 })
      .then((d: any) => (d.assets ?? []).find((a: any) => a.key === "icon")?.value ?? null)
      .catch(() => {
        iconCache.delete(spellId); // reintentar en la próxima carga
        return null;
      });
    iconCache.set(spellId, p);
  }
  return p;
}

/** Agrega el ícono a cada talento con spellId (en paralelo, con fallback si falla). */
export async function attachIcons(specs: Specs, token: string): Promise<Specs> {
  const all = [...specs.trees.flatMap((t) => t.talents), ...specs.pvp];
  await Promise.all(
    all.map(async (t) => {
      if (t.spellId) t.icon = (await spellIcon(t.spellId, token)) ?? FALLBACK_ICON;
    }),
  );
  return specs;
}

/** Normaliza las dos formas conocidas de la respuesta (retail y classic) sin asumir campos. */
export function parseSpecs(data: any): Specs {
  let trees: TalentTree[] = [];
  let active: string | null = data?.active_specialization?.name ?? null;

  if (Array.isArray(data?.specialization_groups)) {
    const groups: any[] = data.specialization_groups;
    const g = groups.find((x) => x.is_active) ?? groups[0];
    trees = (g?.specializations ?? []).map((s: any) => ({
      name: s.specialization_name ?? s.specialization?.name ?? "Árbol",
      points: s.talent_points_spent ?? null,
      isActive: false,
      talents: (s.talents ?? []).map(toTalent),
    }));
  }

  if (Array.isArray(data?.specializations)) {
    trees = data.specializations.map((s: any) => {
      const loadout = (s.loadouts ?? []).find((l: any) => l.is_active) ?? s.loadouts?.[0];
      const fromLoadout = [...(loadout?.selected_class_talents ?? []), ...(loadout?.selected_spec_talents ?? [])];
      return {
        name: s.specialization?.name ?? s.specialization_name ?? "Especialización",
        points: null,
        isActive: false,
        talents: [...(s.talents ?? []), ...fromLoadout].map(toTalent),
      };
    });
  }

  // Puntos por rama: si la API no los trae, se suman los rangos de los talentos
  trees = trees.map((t) => ({ ...t, points: t.points ?? t.talents.reduce((n, x) => n + (x.rank || 0), 0) }));
  // Especialización principal = rama con más puntos (si la API no envía una activa)
  if (!active) {
    const best = [...trees].sort((a, b) => (b.points ?? 0) - (a.points ?? 0))[0];
    if (best && (best.points ?? 0) > 0) active = best.name;
  }
  trees = trees.map((t) => ({ ...t, isActive: !!active && t.name === active }));
  const pvp: Talent[] = (data?.specializations ?? [])
    .flatMap((s: any) => s.pvp_talent_slots ?? [])
    .map((p: any) => toTalent({ talent: p.selected?.talent, spell_tooltip: p.selected?.spell_tooltip }))
    .filter((t: Talent) => t.id !== null);
  return { active, trees, pvp };
}

export async function getSpecs(slug: string, token: string): Promise<Specs> {
  return attachIcons(parseSpecs(await bnet(`${characterPath(slug)}/specializations`, token)), token);
}

/* ------------------------------------------ Logros ------------------------------------------ */

export type Achievement = {
  id: number;
  name: string;
  description: string | null;
  points: number | null;
  /** epoch ms; null si no está completado */
  completedAt: number | null;
};
export type AchievementsData = { totalPoints: number; total: number; completed: Achievement[] };

/**
 * Logros del personaje. El perfil solo trae id, nombre y fecha; con `enrich` se consultan
 * descripción y puntos en la API de datos de juego (los más recientes primero, límite `enrichLimit`).
 */
export async function getAchievements(slug: string, token: string, enrich = false, enrichLimit = 200): Promise<AchievementsData> {
  const data = await bnet(`${characterPath(slug)}/achievements`, token);
  const completed: Achievement[] = (data.achievements ?? [])
    .filter((a: any) => a.completed_timestamp)
    .map((a: any) => ({
      id: a.id ?? a.achievement?.id,
      name: a.achievement?.name ?? `Logro #${a.id}`,
      description: a.achievement?.description ?? null,
      points: a.achievement?.points ?? null,
      completedAt: a.completed_timestamp,
    }))
    .sort((a: Achievement, b: Achievement) => (b.completedAt ?? 0) - (a.completedAt ?? 0));

  if (enrich) {
    const targets = completed.slice(0, enrichLimit);
    for (let i = 0; i < targets.length; i += 10) {
      await Promise.allSettled(
        targets.slice(i, i + 10).map(async (a) => {
          const d = await bnet(`/data/wow/achievement/${a.id}`, token, { namespace: staticNamespace(), revalidate: 86400 });
          a.name = d.name ?? a.name;
          a.description = d.description ?? a.description;
          a.points = d.points ?? a.points;
        }),
      );
    }
  }

  const summed = completed.reduce((n, a) => n + (a.points ?? 0), 0);
  return {
    totalPoints: data.total_points ?? summed,
    total: data.total_quantity ?? completed.length,
    completed,
  };
}
