"use client";
import { use, useEffect, useState } from "react";
import { load, save } from "../../../lib/storage";
import {
  persistentIdentity,
  publicPoint,
  hex,
  bytes,
  verifyJourney,
} from "../../../lib/evidence.mjs";
import { products } from "../../../lib/products.mjs";
export default function Review({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params),
    [report, set] = useState<any>(),
    [message, tell] = useState(""),
    [email, setEmail] = useState(""),
    [session, signIn] = useState(""),
    [approved, approve] = useState(false),
    [reason, setReason] = useState(""),
    [action, setAction] = useState("hold"),
    [decision, signed] = useState<any>(),
    [product, choose] = useState("wegovy-single");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  useEffect(() => {
    const auth = new URLSearchParams(location.hash.slice(1)).get(
      "access_token",
    );
    if (auth) {
      signIn(auth);
      history.replaceState(null, "", location.pathname);
    }
    fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "read", read: token }),
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const d = await r.json();
        set(d);
        if (d.payload.signedLog) {
          const check = await verifyJourney(
            d.payload.signedLog,
            d.payload.point,
            d.payload.box.shipment,
            d.payload.signedLog.length,
          );
          tell(
            check.valid
              ? "Device log signatures verified"
              : "Report contains unresolved log faults.",
          );
        }
      })
      .catch(() => tell("Report expired, revoked or unavailable."));
  }, [token]);
  async function enrollment() {
    try {
      const signing = await persistentIdentity(load, save),
        point = await publicPoint(signing);
      const r = await fetch("/api/pharmacist", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + session,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ point }),
      });
      if (!r.ok) throw Error();
      const p = await r.json();
      if (p.point !== point)
        throw Error("Use the browser holding your registered signing key");
      approve(p.approved);
      tell(
        p.approved
          ? "Pharmacist key verified"
          : "Enrollment received. An administrator must verify your pharmacist status before approving the key.",
      );
    } catch (e: any) {
      tell(e.message || "Could not verify pharmacist");
    }
  }
  async function signDecision() {
    try {
      const signing = await persistentIdentity(load, save),
        expires = Date.now() + 600000,
        nonce = crypto.randomUUID();
      const data = {
        report_id: report.id,
        action,
        reason: reason.trim(),
        expires,
        nonce,
      };
      const payload = JSON.stringify(data),
        signature = hex(
          await crypto.subtle.sign(
            { name: "ECDSA", hash: "SHA-256" },
            signing.privateKey,
            bytes(payload),
          ),
        );
      const box = report.payload.box;
      const override =
        action === "inspection" && box
          ? {
              payload: [
                "VOUCH_OVERRIDE",
                box.device_id,
                box.shipment,
                box.tip,
                Math.floor(expires / 1000),
                nonce,
                reason.replaceAll("|", " "),
              ].join("|"),
              signature: "",
            }
          : null;
      if (override)
        override.signature = hex(
          await crypto.subtle.sign(
            { name: "ECDSA", hash: "SHA-256" },
            signing.privateKey,
            bytes(override.payload),
          ),
        );
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + session,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "decision",
          read: token,
          decision: { payload, signature },
          override,
        }),
      });
      if (!response.ok) throw Error();
      signed(override || { payload, signature });
      tell("Signed review recorded. Access decision is scoped to this report.");
    } catch {
      tell("Could not record the signed review.");
    }
  }
  return (
    <main>
      <a href="/">Vouch</a>
      <section className="panel">
        <h1>Pharmacist report</h1>
        <p>{message}</p>
        {report && (
          <>
            <h2>{report.payload.result}</h2>
            <p>{report.payload.text}</p>
            <p>{report.payload.grade}</p>
            <p>Expires {new Date(report.expires).toLocaleString()}</p>
            <pre>{report.payload.evidence}</pre>
            <p>{report.payload.claim}</p>
            {report.payload.images?.map((p: any, i: number) => (
              <figure key={i}>
                <img src={p.data} alt={p.kind} style={{ maxWidth: "100%" }} />
                <figcaption>{p.kind}</figcaption>
              </figure>
            ))}
            <details>
              <summary>Timeline and signed evidence</summary>
              <pre>
                {JSON.stringify(
                  report.payload.signedLog || report.payload.timeline,
                  null,
                  2,
                )}
              </pre>
            </details>
            {report.decision && (
              <details open>
                <summary>Signed pharmacist review</summary>
                <pre>{JSON.stringify(report.decision, null, 2)}</pre>
              </details>
            )}
            {!session ? (
              <>
                <label>
                  Pharmacist email
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <button
                  onClick={async () => {
                    if (!url || !key) {
                      tell("Authentication configuration required");
                      return;
                    }
                    const r = await fetch(
                      url +
                        "/auth/v1/otp?redirect_to=" +
                        encodeURIComponent(location.href),
                      {
                        method: "POST",
                        headers: {
                          apikey: key,
                          "Content-Type": "application/json",
                        },
                        body: JSON.stringify({ email, create_user: true }),
                      },
                    );
                    tell(
                      r.ok
                        ? "Check your email to sign in."
                        : "Could not send sign-in email.",
                    );
                  }}
                >
                  Email sign-in link
                </button>
              </>
            ) : (
              <>
                <button onClick={enrollment}>Verify signing key</button>
                <label>
                  Decision
                  <select
                    value={action}
                    onChange={(e) => setAction(e.target.value)}
                  >
                    <option value="hold">Continue hold</option>
                    <option value="inspection">
                      Access for supervised inspection
                    </option>
                    <option value="replacement">Replacement advised</option>
                    <option value="cleared">Cleared by pharmacist</option>
                  </select>
                </label>
                <label>
                  Review reason
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <button
                  disabled={!approved || reason.trim().length < 3}
                  onClick={signDecision}
                >
                  Sign review
                </button>
                {decision && <pre>{JSON.stringify(decision, null, 2)}</pre>}
                {approved && (
                  <details>
                    <summary>Sign a reviewed medicine profile</summary>
                    <p>
                      Confirm the exact product and source label before signing.
                    </p>
                    <select
                      value={product}
                      onChange={(e) => choose(e.target.value)}
                    >
                      {products
                        .filter((p) => p.days)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                    <button
                      onClick={async () => {
                        const p = products.find((p) => p.id === product)!,
                          signing = await persistentIdentity(load, save);
                        const payload = [
                          "VOUCH_PROFILE",
                          p.id,
                          p.id,
                          p.days * 86400,
                          p.firstUseDays,
                          Math.floor(Date.now() / 1000) + 30 * 86400,
                          "reviewed",
                        ].join("|");
                        const signature = hex(
                          await crypto.subtle.sign(
                            { name: "ECDSA", hash: "SHA-256" },
                            signing.privateKey,
                            bytes(payload),
                          ),
                        );
                        signed({ payload, signature });
                        tell(
                          "Profile signed. Provision this key as the board profile trust root.",
                        );
                      }}
                    >
                      I checked the label · sign profile
                    </button>
                  </details>
                )}
              </>
            )}
          </>
        )}
      </section>
    </main>
  );
}
