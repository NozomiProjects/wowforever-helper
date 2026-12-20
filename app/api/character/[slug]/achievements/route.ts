import { NextRequest, NextResponse } from "next/server";
import { getAchievements } from "@/lib/blizzard";
import { getSession } from "@/lib/session";

export async function GET(_: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const { slug } = await params;
  try {
    return NextResponse.json(await getAchievements(slug, s.accessToken, true));
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
