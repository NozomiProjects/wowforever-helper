import { cookies } from "next/headers";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

const COOKIE = "wf_session";

function key() {
  const s = process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("Falta NEXTAUTH_SECRET");
  return createHash("sha256").update(s).digest();
}

export type Session = { accessToken: string; exp: number };

export function seal(data: object): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(JSON.stringify(data), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64url");
}

export function unseal<T>(v: string): T | null {
  try {
    const b = Buffer.from(v, "base64url");
    const d = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"));
  } catch {
    return null;
  }
}

export const cookieOpts = (maxAge: number) => ({
  httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge,
});

export async function setSession(accessToken: string, expiresIn: number) {
  const jar = await cookies();
  jar.set(COOKIE, seal({ accessToken, exp: Date.now() + expiresIn * 1000 }), cookieOpts(expiresIn));
}

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const v = jar.get(COOKIE)?.value;
  if (!v) return null;
  const s = unseal<Session>(v);
  return s && s.exp > Date.now() ? s : null;
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}
