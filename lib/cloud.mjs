import { createHash, randomBytes, createPublicKey, verify } from "node:crypto";
import { canonical } from "./canonical.mjs";
export const digest = (s) => createHash("sha256").update(s).digest("hex");
export const token = () => randomBytes(32).toString("hex");
export function configured() {
  return !!(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}
export async function cloud(path, options = {}) {
  if (!configured()) throw Error("Database configuration required");
  const response = await fetch(
    process.env.NEXT_PUBLIC_SUPABASE_URL + "/rest/v1/" + path,
    {
      ...options,
      cache: "no-store",
      headers: {
        apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: "Bearer " + process.env.SUPABASE_SERVICE_ROLE_KEY,
        "Content-Type": "application/json",
        Prefer: "return=representation",
        ...options.headers,
      },
    },
  );
  if (!response.ok) throw Error("Database request failed");
  return response.status === 204 ? null : response.json();
}
export async function user(req) {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) throw Error("Sign in required");
  const r = await fetch(
    process.env.NEXT_PUBLIC_SUPABASE_URL + "/auth/v1/user",
    {
      headers: {
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        Authorization: auth,
      },
      cache: "no-store",
    },
  );
  if (!r.ok) throw Error("Sign in required");
  return r.json();
}
export function verifyPoint(point, text, signature) {
  try {
    if (!/^04[0-9a-f]{128}$/.test(point) || !/^[0-9a-f]{128}$/.test(signature))
      return false;
    const key = createPublicKey({
      format: "jwk",
      key: {
        kty: "EC",
        crv: "P-256",
        x: Buffer.from(point.slice(2, 66), "hex").toString("base64url"),
        y: Buffer.from(point.slice(66), "hex").toString("base64url"),
      },
    });
    return verify(
      "sha256",
      Buffer.from(text),
      { key, dsaEncoding: "ieee-p1363" },
      Buffer.from(signature, "hex"),
    );
  } catch {
    return false;
  }
}
export function verifyEntry(point, row) {
  return (
    row.version === 1 &&
    digest(canonical(row)) === row.hash &&
    verifyPoint(point, canonical(row), row.signature)
  );
}
export async function pharmacist(req) {
  const auth = await user(req),
    rows = await cloud(
      "pharmacists?auth_uid=eq." +
        encodeURIComponent(auth.id) +
        "&approved=eq.true",
    );
  if (!rows.length) throw Error("Verified pharmacist account required");
  return rows[0];
}
export const problem = (e, status = 503) =>
  Response.json(
    {
      error:
        status === 503
          ? "Service needs configuration or is unavailable"
          : e.message,
    },
    { status },
  );
