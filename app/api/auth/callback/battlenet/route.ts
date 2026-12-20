import { NextRequest, NextResponse } from "next/server";
import { appUrl, oauthHost, redirectUri } from "@/lib/blizzard";
import { cookieOpts, seal } from "@/lib/session";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (!code || !state || state !== req.cookies.get("wf_state")?.value) {
    return NextResponse.redirect(`${appUrl()}/?error=state`);
  }
  const basic = Buffer.from(`${process.env.BATTLENET_CLIENT_ID}:${process.env.BATTLENET_CLIENT_SECRET}`).toString("base64");
  const tr = await fetch(`${oauthHost()}/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri() }),
  });
  if (!tr.ok) return NextResponse.redirect(`${appUrl()}/?error=token`);
  const t = await tr.json();
  const res = NextResponse.redirect(`${appUrl()}/`);
  res.cookies.set("wf_session", seal({ accessToken: t.access_token, exp: Date.now() + t.expires_in * 1000 }), cookieOpts(t.expires_in));
  res.cookies.delete("wf_state");
  return res;
}
