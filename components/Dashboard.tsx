"use client";

import { useEffect, useMemo, useState } from "react";
import { buildPlan, dungeonsForLevel, MIN_DUNGEON_LEVEL } from "@/lib/suggestions";
import { estimateRested, RESTED_TOOLTIP } from "@/lib/rested";
import { FALLBACK_ICON, type AchievementsData, type Specs } from "@/lib/blizzard";
import AchievementsList from "@/components/AchievementsList";

type Char = {
  name: string; surname: string | null; slug: string; level: number; ruleset: string | null;
  class: string | null; race: string | null; faction?: string | null; factionName?: string | null;
  lastLogin: number | null;
};
const fullName = (n: string, s?: string | null) => [n, s].filter(Boolean).join(" ");

type Item = { id: number; name: string; slot: string; quality: string; level: number };
type Detail = {
  name: string; surname: string | null; level: number; race: string | null; faction?: string | null;
  class: string | null; guild: string | null; ruleset: string | null; itemLevel: number;
  render: string | null; equipment: Item[]; achievementIds: number[]; spec: string | null;
  lastLogin: number | null; specialization: Specs | null;
  achievements: { totalPoints: number; total: number } | null;
};

type FactionKey = "ALLIANCE" | "HORDE" | null;

const ALLIANCE_RACES = [
  "humano", "human", "enano", "dwarf", "elfo de la noche", "night elf",
  "gnomo", "gnome", "draenei", "huargen", "worgen", "alto elfo", "high elf",
];
const HORDE_RACES = [
  "orco", "orc", "no-muerto", "no muerto", "renegado", "undead", "forsaken",
  "tauren", "trol", "troll", "elfo de sangre", "blood elf", "goblin",
];

const normStr = (s?: string | null) =>
  (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

function resolveFaction(faction?: string | null, race?: string | null): FactionKey {
  const f = normStr(faction);
  if (f === "alliance" || f === "alianza") return "ALLIANCE";
  if (f === "horde" || f === "horda") return "HORDE";
  const r = normStr(race);
  if (r && ALLIANCE_RACES.some((x) => r.includes(x))) return "ALLIANCE";
  if (r && HORDE_RACES.some((x) => r.includes(x))) return "HORDE";
  return null;
}

const FACTION_CARD_BG: Record<"ALLIANCE" | "HORDE" | "NEUTRAL", string> = {
  ALLIANCE: "border-blue-400/20 bg-blue-950/20 bg-gradient-to-br from-blue-950/35 via-zinc-950/90 to-black",
  HORDE: "border-red-400/20 bg-red-950/20 bg-gradient-to-br from-red-950/35 via-zinc-950/90 to-black",
  NEUTRAL: "border-white/10 bg-zinc-950/40 bg-gradient-to-br from-zinc-900/40 via-zinc-950/90 to-black",
};

const FACTION_AMBIENT: Record<"ALLIANCE" | "HORDE" | "NEUTRAL", string> = {
  ALLIANCE: "bg-blue-950/20",
  HORDE: "bg-red-950/20",
  NEUTRAL: "bg-transparent",
};

const QUALITY: Record<string, string> = {
  POOR: "text-gray-500", COMMON: "text-white", UNCOMMON: "text-green-400", RARE: "text-blue-400",
  EPIC: "text-purple-400", LEGENDARY: "text-orange-400", ARTIFACT: "text-yellow-300", HEIRLOOM: "text-cyan-300",
};

const TIMES = [
  { label: "30 min", value: 30 },
  { label: "1 hora", value: 60 },
  { label: "2+ horas", value: 120 },
];

const TABS = [
  { id: "equipo", label: "Equipo" },
  { id: "talentos", label: "Talentos" },
  { id: "logros", label: "Logros" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function RestedBadge({ level, lastLogin }: { level: number; lastLogin: number | null }) {
  const r = estimateRested(level, lastLogin);
  if (!r) return null;
  return (
    <span
      title={RESTED_TOOLTIP}
      className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[11px] ${r.full ? "bg-yellow-400/20 text-yellow-300" : "bg-sky-400/15 text-sky-300"}`}
    >
      {r.full ? "⚡ Descanso al 100%" : `Descanso estimado: ${r.percent}%`}
    </span>
  );
}

export default function Dashboard() {
  const [chars, setChars] = useState<Char[]>([]);
  const [charsLoaded, setCharsLoaded] = useState(false);
  const [selected, setSelected] = useState<Char | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [time, setTime] = useState(60);
  const [tab, setTab] = useState<Tab>("equipo");
  const [ach, setAch] = useState<AchievementsData | null>(null);
  const [achError, setAchError] = useState<string | null>(null);
  const [achLoading, setAchLoading] = useState(false);

  useEffect(() => {
    fetch("/api/characters")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        setChars(j.characters);
      })
      .catch((e) => setError(e.message))
      .finally(() => setCharsLoaded(true));
  }, []);

  useEffect(() => {
    if (!selected) return;
    setDetail(null);
    setAch(null);
    setAchError(null);
    setTab("equipo");
    setError(null);

    // La API de Blizzard no expone perfil para personajes menores a nivel 10
    if (selected.level < 10) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    fetch(`/api/character/${encodeURIComponent(selected.slug)}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        if (!cancelled) setDetail(j);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selected]);

  // Los logros (con descripción y puntos) se cargan solo al abrir la pestaña
  useEffect(() => {
    if (tab !== "logros" || !selected || selected.level < 10 || ach || achLoading || achError) return;
    setAchLoading(true);
    setAchError(null);
    fetch(`/api/character/${encodeURIComponent(selected.slug)}/achievements`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        setAch(j);
      })
      .catch((e) => setAchError(e.message))
      .finally(() => setAchLoading(false));
  }, [tab, selected, ach, achLoading, achError]);

  // Re-escanear tooltips de Wowhead al cambiar personaje o pestaña
  useEffect(() => {
    if (!detail) return;
    const t = setTimeout(() => {
      try {
        (window as any).$WowheadPower?.refreshLinks?.();
      } catch {
        /* power.js aún no cargó o no soporta refresh: se ignora */
      }
    }, 0);
    return () => clearTimeout(t);
  }, [detail, tab]);

  const activeFaction = useMemo<FactionKey>(() => {
    if (!selected) return null;
    return resolveFaction(detail?.faction ?? selected.faction, detail?.race ?? selected.race);
  }, [selected, detail]);

  const factionKey = activeFaction ?? "NEUTRAL";
  const cardSurface = `rounded-lg border p-6 transition-colors duration-500 ${FACTION_CARD_BG[factionKey]}`;

  const dungeons = useMemo(() => (detail ? dungeonsForLevel(detail.level, time) : []), [detail, time]);
  const visibleDungeons = dungeons.filter((d) => d.cabe);

  const { plan, total } = useMemo(
    () => (detail ? buildPlan({ ...detail, className: detail.class }, time) : { plan: [], total: 0 }),
    [detail, time],
  );

  // Vista inicial centrada cuando aún no se eligió ningún personaje
  if (!selected) {
    return (
      <section className="mx-auto max-w-4xl py-8">
        <div className="mb-8 text-center">
          <h2 className="text-2xl font-bold tracking-wide text-gold">Selecciona tu personaje</h2>
          <p className="mt-1 text-sm text-white/60">
            Elige un personaje de WoW: Forever para ver su equipo, talentos, logros y plan diario.
          </p>
        </div>

        {error && (
          <p className="mx-auto mb-6 max-w-xl rounded border border-red-500/40 bg-red-500/10 p-3 text-center text-sm text-red-300">
            {error}
          </p>
        )}

        {!charsLoaded && !error && (
          <p className="text-center text-sm text-white/50">Cargando personajes…</p>
        )}

        {charsLoaded && chars.length === 0 && !error && (
          <p className="text-center text-sm text-white/50">No se encontraron personajes en esta cuenta.</p>
        )}

        {chars.length > 0 && (
          <ul className="grid justify-center gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {chars.map((c) => {
              const cf = resolveFaction(c.faction, c.race);
              const tint =
                cf === "ALLIANCE"
                  ? "border-blue-400/25 bg-gradient-to-br from-blue-950/35 via-zinc-950/90 to-black hover:border-gold/70"
                  : cf === "HORDE"
                    ? "border-red-400/25 bg-gradient-to-br from-red-950/35 via-zinc-950/90 to-black hover:border-gold/70"
                    : "border-white/10 bg-black/40 hover:border-gold/70";
              return (
                <li key={c.slug}>
                  <button
                    onClick={() => setSelected(c)}
                    className={`flex h-full w-full flex-col justify-between rounded-lg border p-4 text-left transition-colors duration-300 ${tint}`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-base font-bold text-gold">{fullName(c.name, c.surname)}</span>
                        <span className="shrink-0 rounded bg-white/10 px-2 py-0.5 text-xs font-semibold text-white/80">
                          Nv {c.level}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-white/60">
                        {[c.race, c.class, c.ruleset].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                    <div className="mt-3">
                      <RestedBadge level={c.level} lastLogin={c.lastLogin} />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  }

  return (
    <>
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 -z-10 transition-colors duration-500 ${FACTION_AMBIENT[factionKey]}`}
      />
      <div className="grid gap-6 md:grid-cols-[260px_1fr]">
        <aside>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm uppercase tracking-widest text-white/50">Personajes</h2>
          </div>
          <ul className="space-y-1.5">
            {chars.map((c) => {
              const isSel = selected.slug === c.slug;
              return (
                <li key={c.slug}>
                  <button
                    onClick={() => setSelected(c)}
                    className={`w-full rounded border px-3 py-2 text-left text-sm transition-colors ${
                      isSel ? "border-gold bg-gold/10" : "border-white/10 hover:bg-white/5"
                    }`}
                  >
                    <div className="font-semibold">{fullName(c.name, c.surname)}</div>
                    <div className="text-xs text-white/50">
                      {[`Nv ${c.level}`, c.race, c.class, c.ruleset].filter(Boolean).join(" · ")}
                    </div>
                    <RestedBadge level={c.level} lastLogin={c.lastLogin} />
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        <section>
          {selected.level < 10 ? (
            <div className={cardSurface}>
              <h2 className="text-3xl font-bold text-gold">{fullName(selected.name, selected.surname)}</h2>
              <p className="mt-1 text-sm text-white/60">
                {[`Nivel ${selected.level}`, selected.race, selected.class, selected.ruleset].filter(Boolean).join(" · ")}
              </p>
              <div className="mt-5 rounded-md border border-gold/30 bg-gold/10 p-4 text-sm text-amber-100">
                Este personaje es nivel {selected.level}. La API de Blizzard solo muestra el perfil, equipo y talentos a partir de nivel 10.
              </div>
            </div>
          ) : (
            <>
              {error && (
                <p className="mb-4 rounded border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>
              )}
              {loading && <p className="text-white/50">Cargando personaje…</p>}
              {detail && (
                <div className="space-y-6">
                  <div className={`grid items-center gap-6 md:grid-cols-2 ${cardSurface}`}>
                    <div className="flex h-[380px] w-full items-center justify-center overflow-hidden rounded-md bg-gradient-to-b from-white/[0.03] to-transparent sm:h-[440px]">
                      {detail.render ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={detail.render}
                          alt={fullName(detail.name, detail.surname)}
                          className="h-full w-full scale-125 object-contain drop-shadow-[0_0_30px_rgba(230,195,106,0.25)]"
                        />
                      ) : (
                        <p className="text-white/40">Sin render disponible</p>
                      )}
                    </div>
                    <div>
                      <h2 className="text-3xl font-bold text-gold">{fullName(detail.name, detail.surname)}</h2>
                      <div className="mb-4"><RestedBadge level={detail.level} lastLogin={detail.lastLogin} /></div>
                      <dl className="grid grid-cols-2 gap-3 text-sm">
                        {[
                          ["Nivel", detail.level], ["Raza", detail.race || "—"], ["Clase", detail.class || "—"], ["Especialización", detail.spec || "—"],
                          ["Hermandad", detail.guild ?? "—"], ["Ruleset", detail.ruleset || "—"], ["Item level", detail.itemLevel],
                        ].map(([k, v]) => (
                          <div key={String(k)} className="rounded bg-white/5 p-2.5">
                            <dt className="text-xs uppercase text-white/40">{k}</dt>
                            <dd className="font-medium">{v}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </div>

                  <div className={cardSurface}>
                    <div role="tablist" className="flex border-b border-white/10">
                      {TABS.map((t) => (
                        <button
                          key={t.id}
                          role="tab"
                          aria-selected={tab === t.id}
                          onClick={() => setTab(t.id)}
                          className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
                            tab === t.id ? "border-gold text-gold" : "border-transparent text-white/50 hover:text-white"
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    <div className="pt-5">
                      {tab === "equipo" && (
                        <ul className="grid gap-2 text-sm md:grid-cols-2">
                          {detail.equipment.map((i) => (
                            <li key={`${i.slot}-${i.id}`} className="flex items-center justify-between gap-2 rounded bg-white/5 px-3 py-2">
                              <span className="text-white/40">{i.slot}</span>
                              <a
                                href={`https://www.wowhead.com/forever/es/item=${i.id}`}
                                data-wowhead={`item=${i.id}&domain=es.forever`}
                                className={`text-right font-medium ${QUALITY[i.quality] ?? "text-white"}`}
                                target="_blank" rel="noreferrer"
                              >
                                {i.name}
                              </a>
                            </li>
                          ))}
                          {detail.equipment.length === 0 && <li className="text-white/40 md:col-span-2">Sin datos de equipo.</li>}
                        </ul>
                      )}

                      {tab === "talentos" && <TalentsPanel specs={detail.specialization} level={detail.level} />}

                      {tab === "logros" && (
                        <div>
                          {achError && <p className="rounded border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{achError}</p>}
                          {achLoading && <p className="text-sm text-white/50">Cargando logros…</p>}
                          {ach && <AchievementsList data={ach} />}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className={cardSurface}>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-xl font-semibold text-gold">Plan de hoy</h3>
                      <div className="flex gap-2">
                        {TIMES.map((t) => (
                          <button
                            key={t.value}
                            onClick={() => setTime(t.value)}
                            className={`rounded border px-3 py-1 text-sm ${time === t.value ? "border-gold bg-gold/20" : "border-white/20 hover:bg-white/10"}`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <ul className="space-y-2">
                      {plan.map((s) => (
                        <li key={s.id} className="flex items-center justify-between rounded bg-white/5 p-3 text-sm">
                          <div>
                            <div className="font-medium">{s.titulo}</div>
                            <div className="text-xs text-white/40">{s.categoria} · prioridad {s.prioridad}</div>
                          </div>
                          <span className="flex items-center gap-3 whitespace-nowrap text-white/60">
                            {s.enlace && (
                              <a href={s.enlace} target="_blank" rel="noopener noreferrer" className="rounded border border-blue-400/50 px-2 py-1 text-xs text-blue-300 hover:bg-blue-400/10">
                                {s.enlaceTexto ?? "Ver guía"} ↗
                              </a>
                            )}
                            {s.enlaceSecundario && (
                              <a href={s.enlaceSecundario} target="_blank" rel="noopener noreferrer" className="rounded border border-white/30 px-2 py-1 text-xs text-white/70 hover:bg-white/10">
                                {s.enlaceSecundarioTexto ?? "Más guías"} ↗
                              </a>
                            )}
                            {s.minutos} min
                          </span>
                        </li>
                      ))}
                      {plan.length === 0 && <li className="text-sm text-white/40">No hay sugerencias para este tiempo.</li>}
                    </ul>
                    <p className="mt-4 text-right text-sm text-white/60">Tiempo total estimado: <b className="text-gold">{total} min</b></p>
                  </div>

                  <div className={cardSurface}>
                    <h3 className="mb-4 text-xl font-semibold text-gold">Mazmorras recomendadas</h3>
                    {detail.level < MIN_DUNGEON_LEVEL ? (
                      <p className="rounded border border-sky-400/30 bg-sky-400/10 p-3 text-sm text-sky-200">
                        A partir del nivel {MIN_DUNGEON_LEVEL} se desbloquean las primeras mazmorras: Hall of Thanes y Sima Ígnea.
                      </p>
                    ) : (
                      <>
                        <ul className="space-y-2">
                          {visibleDungeons.map((d) => (
                            <li key={d.nombre} className="flex items-center justify-between gap-3 rounded bg-white/5 p-3 text-sm">
                              <div>
                                <div className="flex flex-wrap items-center gap-2 font-medium">
                                  {d.nombre}
                                  {d.esNueva && <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 text-[11px] text-emerald-300">Nueva en Forever</span>}
                                </div>
                                <div className="text-xs text-white/40">Nivel {d.nivelMin}–{d.nivelMax} · ~{d.tiempoMin} min</div>
                              </div>
                              <a href={d.guia} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap rounded border border-blue-400/50 px-2 py-1 text-xs text-blue-300 hover:bg-blue-400/10">
                                Ver guía de mazmorra ↗
                              </a>
                            </li>
                          ))}
                          {visibleDungeons.length === 0 && (
                            <li className="text-sm text-white/40">
                              {dungeons.length === 0 ? "No hay mazmorras para tu nivel actual." : "Ninguna mazmorra de tu nivel cabe en este tiempo; prueba con más tiempo disponible."}
                            </li>
                          )}
                        </ul>
                        {dungeons.length > visibleDungeons.length && visibleDungeons.length > 0 && (
                          <p className="mt-3 text-xs text-white/40">{dungeons.length - visibleDungeons.length} mazmorra(s) más necesitan más tiempo del seleccionado.</p>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}

const TREE_STYLES = [
  "from-red-950/60 via-black/60 to-black/80 border-red-400/20",
  "from-emerald-950/60 via-black/60 to-black/80 border-emerald-400/20",
  "from-indigo-950/60 via-black/60 to-black/80 border-indigo-400/20",
  "from-amber-950/60 via-black/60 to-black/80 border-amber-400/20",
];

type Sel = { tree: number; talent: number };

function firstTalent(specs: Specs | null): Sel | null {
  if (!specs) return null;
  const tree = specs.trees.findIndex((t) => t.talents.length > 0);
  return tree >= 0 ? { tree, talent: 0 } : null;
}

function TalentIcon({ src, alt, className }: { src: string; alt: string; className: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className={className}
      onError={(e) => {
        if (e.currentTarget.src !== FALLBACK_ICON) e.currentTarget.src = FALLBACK_ICON;
      }}
    />
  );
}

function TalentsPanel({ specs, level }: { specs: Specs | null; level: number }) {
  const [sel, setSel] = useState<Sel | null>(() => firstTalent(specs));
  useEffect(() => setSel(firstTalent(specs)), [specs]);

  if (!specs) return <p className="text-sm text-white/40">No se pudieron cargar los talentos.</p>;

  const spent = specs.trees.reduce((n, t) => n + (t.points ?? 0), 0);
  const maxPoints = Math.max(0, level - 9);
  const breakdown = specs.trees.length ? specs.trees.map((t) => t.points ?? 0).join(" / ") : "—";
  const current = sel ? specs.trees[sel.tree]?.talents[sel.talent] : undefined;
  const currentTree = sel ? specs.trees[sel.tree] : undefined;

  return (
    <div className="space-y-5 text-sm">
      {/* Resumen */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gold/30 bg-gradient-to-r from-gold/10 via-black/40 to-black/40 px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
          <div>
            <div className="text-[11px] uppercase tracking-widest text-white/40">Distribución</div>
            <div className="font-mono text-lg font-bold text-gold">{breakdown}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-widest text-white/40">Puntos gastados</div>
            <div className="text-lg font-bold">
              <span className={spent > maxPoints ? "text-orange-300" : "text-white"}>{spent}</span>
              <span className="text-white/40"> / {maxPoints}</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-widest text-white/40">Especialización</div>
            <div className="text-lg font-bold text-white">{specs.active ?? "—"}</div>
          </div>
        </div>
        <a
          href="https://wowforevertalent.com/es/"
          target="_blank"
          rel="noopener noreferrer"
          className="rounded border border-gold/60 px-4 py-2 text-sm font-semibold text-gold hover:bg-gold/10"
        >
          Abrir calculadora completa ↗
        </a>
      </div>

      {specs.trees.length === 0 ? (
        <p className="text-white/40">No hay talentos para mostrar.</p>
      ) : (
        <div className="grid gap-5 xl:grid-cols-4">
          {/* Ramas */}
          <div className="grid gap-5 md:grid-cols-3 xl:col-span-3">
            {specs.trees.map((t, ti) => (
              <section
                key={t.name}
                className={`rounded-lg border bg-gradient-to-b p-5 ${TREE_STYLES[ti % TREE_STYLES.length]} ${
                  t.isActive ? "ring-1 ring-gold/60" : ""
                }`}
              >
                <header className="mb-4 flex items-center justify-between border-b border-white/10 pb-2.5">
                  <h4 className="font-semibold text-white">
                    {t.name}
                    {t.isActive && <span className="ml-1 text-gold">★</span>}
                  </h4>
                  <span className="rounded bg-black/50 px-2 py-0.5 font-mono text-xs text-gold">{t.points ?? 0}</span>
                </header>
                {t.talents.length === 0 ? (
                  <p className="py-6 text-center text-xs text-white/30">Sin puntos en esta rama</p>
                ) : (
                  <ul className="grid grid-cols-3 gap-x-4 gap-y-5">
                    {t.talents.map((tl, i) => {
                      const active = sel?.tree === ti && sel?.talent === i;
                      return (
                        <li key={`${tl.id}-${i}`}>
                          <button
                            type="button"
                            onClick={() => setSel({ tree: ti, talent: i })}
                            onMouseEnter={() => setSel({ tree: ti, talent: i })}
                            className="group flex w-full flex-col items-center gap-1.5 text-center"
                          >
                            <span
                              className={`relative block h-14 w-14 overflow-hidden rounded-md border-2 bg-black shadow-[0_0_10px_rgba(0,0,0,0.8)] transition ${
                                active ? "border-gold shadow-[0_0_14px_rgba(230,195,106,0.6)]" : "border-gold/50 group-hover:border-gold"
                              }`}
                            >
                              <TalentIcon src={tl.icon} alt={tl.name} className="h-full w-full object-cover" />
                              <span className="absolute bottom-0 right-0 rounded-tl bg-black/85 px-1 text-[9px] font-bold leading-4 text-green-300">
                                Rango {tl.rank}
                              </span>
                            </span>
                            <span className={`line-clamp-2 px-0.5 text-[11px] leading-snug ${active ? "text-gold" : "text-white/75"}`}>
                              {tl.name}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {/* Inspector */}
          <aside className="self-start rounded-lg border border-gold/30 bg-gradient-to-b from-[#1d1a12] to-black/80 p-5 xl:sticky xl:top-4">
            {current && currentTree ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <span className="relative block h-16 w-16 shrink-0 overflow-hidden rounded-md border-2 border-gold shadow-[0_0_16px_rgba(230,195,106,0.45)]">
                    <TalentIcon src={current.icon} alt={current.name} className="h-full w-full object-cover" />
                  </span>
                  <div>
                    <h4 className="text-base font-bold leading-tight text-gold">{current.name}</h4>
                    <div className="text-xs text-white/50">{currentTree.name}</div>
                    <div className="text-xs font-semibold text-green-300">Rango {current.rank}</div>
                  </div>
                </div>
                <p className="whitespace-pre-line leading-relaxed text-white/80">
                  {current.description ?? "Sin descripción disponible."}
                </p>
                {current.spellId && (
                  <a
                    href={`https://www.wowhead.com/forever/es/spell=${current.spellId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-xs text-blue-300 hover:underline"
                  >
                    Ver en Wowhead ↗
                  </a>
                )}
              </div>
            ) : (
              <p className="text-white/40">Selecciona un talento para ver su detalle.</p>
            )}
          </aside>
        </div>
      )}

      {specs.pvp.length > 0 && (
        <section className="rounded-lg border border-white/10 p-4">
          <h4 className="mb-2 font-semibold">Talentos JcJ</h4>
          <ul className="grid gap-2 md:grid-cols-2">
            {specs.pvp.map((p, i) => (
              <li key={i} className="flex items-center gap-2">
                <TalentIcon src={p.icon} alt={p.name} className="h-8 w-8 rounded border border-gold/50" />
                <span><b>{p.name}</b>{p.description && <span className="text-white/60"> — {p.description}</span>}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
