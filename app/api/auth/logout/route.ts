import { NextResponse } from "next/server";
import { appUrl } from "@/lib/blizzard";
import { clearSession } from "@/lib/session";

export async function GET() {
  await clearSession();
  return NextResponse.redirect(`${appUrl()}/`);
}
