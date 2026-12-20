import { NextResponse } from "next/server";
import { bnet, characterPath, characterSlug } from "@/lib/blizzard";
import { getSession } from "@/lib/session";

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  try {
    const data = await bnet("/profile/user/wow", s.accessToken);
    const base = (data.wow_accounts ?? []).flatMap((a: any) =>
      (a.characters ?? []).map((c: any) => ({
        name: c.name,
        surname: c.surname ?? null,
        slug: characterSlug(c),
        level: c.level,
        ruleset: c.ruleset?.name ?? c.realm?.name ?? null,
        class: c.playable_class?.name ?? null,
        race: c.playable_race?.name ?? null,
        faction: c.faction?.type ?? c.faction?.name ?? null,
        factionName: c.faction?.name ?? null,
      })),
    );
    // Última conexión: solo está en el perfil de cada personaje (falla en silencio por personaje)
    const characters = await Promise.all(
      base.map(async (c: any) => {
        if ((c.level ?? 0) < 10) return { ...c, lastLogin: null };
        try {
          const p = await bnet(characterPath(c.slug), s.accessToken);
          return { ...c, lastLogin: p.last_login_timestamp ?? null };
        } catch {
          return { ...c, lastLogin: null };
        }
      }),
    );
    return NextResponse.json({ characters });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
