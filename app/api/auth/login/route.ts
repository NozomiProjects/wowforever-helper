import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { oauthHost, redirectUri } from "@/lib/blizzard";
import { cookieOpts } from "@/lib/session";

export async function GET() {
  const state = randomBytes(16).toString("hex");
  const url = new URL(`${oauthHost()}/authorize`);
  url.searchParams.set("client_id", process.env.BATTLENET_CLIENT_ID ?? "");
  url.searchParams.set("redirect_uri", redirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "wow.profile");
  url.searchParams.set("state", state);
  const res = NextResponse.redirect(url);
  res.cookies.set("wf_state", state, cookieOpts(600));
  return res;
}
