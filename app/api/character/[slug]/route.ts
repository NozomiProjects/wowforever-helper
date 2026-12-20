import { NextRequest, NextResponse } from "next/server";
import { bnet, characterPath, getAchievements, getSpecs, resolveItemLevel } from "@/lib/blizzard";
import { getSession } from "@/lib/session";

export async function GET(_: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const { slug } = await params;
  const base = characterPath(slug);
  const [profile, media, equipment, specs, ach] = await Promise.allSettled([
    bnet(base, s.accessToken),
    bnet(`${base}/character-media`, s.accessToken),
    bnet(`${base}/equipment`, s.accessToken),
    getSpecs(slug, s.accessToken),
    getAchievements(slug, s.accessToken),
  ]);
  if (profile.status === "rejected") return NextResponse.json({ error: profile.reason.message }, { status: 502 });
  const p = profile.value;
  const assets: { key: string; value: string }[] = media.status === "fulfilled" ? media.value.assets ?? [] : [];
  const pick = (k: string) => assets.find((a) => a.key === k)?.value;
  const achievements = ach.status === "fulfilled" ? ach.value : null;
  const equipped: any[] = equipment.status === "fulfilled" ? equipment.value.equipped_items ?? [] : [];
  return NextResponse.json({
    name: p.name,
    surname: p.surname ?? null,
    level: p.level,
    race: p.race?.name ?? null,
    faction: p.faction?.type ?? p.faction?.name ?? null,
    class: p.character_class?.name ?? null,
    guild: p.guild?.name ?? null,
    ruleset: p.ruleset?.name ?? p.realm?.name ?? null,
    itemLevel: resolveItemLevel(p, equipped),
    lastLogin: p.last_login_timestamp ?? null,
    // Forever no siempre envía active_spec: se deduce de la rama con más puntos
    spec: p.active_spec?.name ?? (specs.status === "fulfilled" ? specs.value.active : null),
    specialization: specs.status === "fulfilled" ? specs.value : null,
    render: pick("main-raw") ?? pick("main") ?? pick("inset") ?? pick("avatar") ?? null,
    equipment: equipped.map((i: any) => ({
      id: i.item?.id, name: i.name, slot: i.slot?.name, slotType: i.slot?.type, quality: i.quality?.type, level: i.level?.value,
    })),
    achievements: achievements && {
      totalPoints: achievements.totalPoints,
      total: achievements.total,
    },
    achievementIds: achievements ? achievements.completed.map((a) => a.id) : [],
  });
}
