import {
  claimBundle,
  reportPayload,
  download,
  pdfReport,
} from "../lib/report-client";
import { load as loadEvidence } from "../lib/storage";
import { uploadImage } from "../lib/photo-client";
import { readReview } from "../lib/review-stream.mjs";
import { useState, useEffect, useRef } from "react";
import { deadline, status } from "../lib/log.mjs";
const products = [
  "Wegovy single-dose pen, cap on",
  "Zepbound single-dose pen or vial",
  "Ozempic or other product",
  "Zepbound KwikPen or multi-dose vial",
];
const events = [
  "Arrived warm",
  "May have frozen",
  "Left out",
  "Arrived late",
  "Got too hot",
  "Fridge failed",
];
function save(data?: any) {
  return new Promise<any>((resolve, reject) => {
    const db = indexedDB.open("vouch-local", 1);
    db.onupgradeneeded = () => db.result.createObjectStore("cases");
    db.onerror = () => reject();
    db.onsuccess = () => {
      const tx = db.result.transaction("cases", "readwrite"),
        store = tx.objectStore("cases");
      const q =
        data === undefined
          ? store.get("current")
          : data === null
            ? store.delete("current")
            : store.put(data, "current");
      tx.oncomplete = () => {
        resolve(q.result);
        db.result.close();
      };
      tx.onabort = () => reject();
    };
  });
}
export default function Rescue({
  judge,
  sample,
}: {
  judge: any;
  sample: number;
}) {
  const [c, set] = useState<any>(),
    [warning, warn] = useState(""),
    [time, tick] = useState(0),
    [photo, image] = useState("");
  const [progress, stage] = useState(""),
    [remove, confirmRemoval] = useState(false);
  const [places, setPlaces] = useState<any[]>([]);
  const confirmed = useRef(false);
  const generation = useRef(0),
    saved = useRef<any>(null),
    queue = useRef(Promise.resolve<any>(null));
  useEffect(() => {
    queue.current = save()
      .then((data) => {
        saved.current = data;
        if (!generation.current) set(data);
      })
      .catch(() => warn("Local storage unavailable."));
    tick(Date.now());
    const id = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!c?.photo) {
      image("");
      return;
    }
    const url = URL.createObjectURL(c.photo);
    image(url);
    return () => URL.revokeObjectURL(url);
  }, [c?.photo]);
  function update(data: any) {
    set(data);
    if (data?.sample) return;
    saved.current = data;
    queue.current = queue.current
      .then(() => save(data))
      .catch(() => warn("Could not update local storage."));
  }
  async function run(data: any) {
    confirmed.current = !!data.confirmed;
    const token = ++generation.current;
    confirmRemoval(false);
    warn("");
    let ocr = "",
      confidence = 0;
    const readableKinds: string[] = [];
    try {
      if (data.photo) {
        stage("Keeper · Reading delivery evidence…");
        const res = await fetch("/api/photo", {
          method: "POST",
          body: data.photo,
        });
        if (!res.ok) throw Error();
        const extracted = await res.json();
        ocr = extracted.text;
        confidence = extracted.confidence;
        if (ocr.trim()) readableKinds.push("delivery");
      }
      if (token !== generation.current) return;
      stage("Challenger · Checking proof and seller terms…");
      for (const item of data.photos || []) {
        const res = await fetch("/api/photo", {
          method: "POST",
          body: item.blob,
        });
        if (res.ok) {
          const read = await res.json();
          ocr += "\\n" + item.kind + ": " + read.text;
          if (read.text?.trim()) readableKinds.push(item.kind);
        }
      }
      const info = {
        incident: data.text,
        delivery: data.date,
        receipt: ocr || "No readable receipt",
        followUp: data.followUp
          ? "Write a follow-up asking for an update on the earlier claim."
          : "",
      };
      update({ ...data, ocr, confidence });
      stage("Challenger & Rescuer · Checking proof and preparing a claim…");
      const result = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
        body: JSON.stringify({
          task: "rescue",
          localOnly: !data.sample,
          policy: data.policy,
          notes: JSON.stringify(info),
          deliveredAt: data.date && Number.isFinite(Date.parse(data.date)) ? new Date(data.date).toISOString() : "",
          followUp: !!data.followUp,
          previousClaim: data.claim || "",
          availableEvidence: readableKinds,
          entries: [
            {
              seq: 1,
              type: "incident",
              time: Math.floor(Date.now() / 1000),
              value: null,
              source: "reported",
              detail: data.text,
            },
            {
              seq: 2,
              type: "photo",
              time: Math.floor(Date.now() / 1000),
              value: null,
              source: "photographed",
              detail: ocr || "No readable image",
            },
            {
              seq: 3,
              type: "delivery_time",
              source: "reported",
              detail: data.date ? "Reported delivery: " + data.date : "Delivery time not supplied",
            },
          ],
        }),
      });
      if (!result.ok) throw Error();
      const analysis = await readReview(result, (event: any) => {
        if (token !== generation.current) return;
        if (event.kind === "tool") stage("Tool completed · " + event.tool.replaceAll("_", " "));
        if (event.kind === "progress") stage(event.role + " · " + event.action + (event.model ? " · " + event.model : ""));
      });
      if (token === generation.current)
        update({
          ...data,
          ocr,
          confidence,
          analysis,
          claim: analysis.claim,
          agentHold: analysis.hold,
          caseStatus: ["replaced", "refunded", "refused", "cleared by pharmacist", "submitted"].includes(data.caseStatus) ? data.caseStatus : "drafted",
          events: [...(data.events || []), { seq: (data.events?.length || 0) + 1, time: Date.now(), type: "analysis_complete", source: "server", model: analysis.model }],
          confirmed: confirmed.current,
        });
    } catch {
      if (token === generation.current)
        warn("Analysis unavailable. Your local draft is still editable.");
    } finally {
      if (token === generation.current) stage("");
    }
  }
  async function example() {
    const id = ++generation.current;
    const canvas = document.createElement("canvas");
    canvas.width = 920;
    canvas.height = 290;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 920, 290);
    ctx.fillStyle = "#121924";
    ctx.font = "bold 40px monospace";
    const date = new Date(Date.now() - 7200000);
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    [
      "DELIVERY RECEIPT   #VC-2048",
      "Delivered " + local.replace("T", " "),
      "Thermometer: 18 C",
      "Ice packs: melted",
    ].forEach((x, i) => ctx.fillText(x, 28, 58 + i * 64));
    const photo = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve),
    );
    if (id !== generation.current) return;
    const data = {
      sample: true,
      text: "Wegovy single-dose pen · Arrived warm · 18°C",
      date: local,
      result: "HOLD",
      days: 28,
      photo,
      created: date.toLocaleString(),
      policy:
        "Report any temperature issue no later than one day after it was dropped off. Include delivery proof and a photo of the lot number.",
      claim: "Please review delivery VC-2048 and advise on a replacement.",
    };
    set(data);
    run(data);
  }
  async function addExampleLot() {
    if (!c?.sample || progress) return;
    const canvas = document.createElement("canvas");
    canvas.width = 920; canvas.height = 280;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#121924"; ctx.font = "bold 36px monospace";
    ["VOUCH DELIVERY TEST", "Order: VC-2048", "Lot number: VCH-DEMO-104", "Evidence supplied for the sample case"].forEach((text, i) => ctx.fillText(text, 24, 52 + i * 61));
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve));
    if (blob) await run({ ...c, photos: [...(c.photos || []).filter((p: any) => p.kind !== "lot_number"), { kind: "lot_number", blob }] });
  }
  useEffect(() => {
    if (sample) example();
  }, [sample]);
  const limit =
      c?.analysis?.deadline || deadline(c?.policy || ""),
    seconds =
      limit?.hours && c?.date
        ? Math.ceil(((limit.dueAt ? Date.parse(limit.dueAt) : Date.parse(c.date) + limit.hours * 3600000) - time) / 1000)
        : 0;
  return (
    <section className="panel">
      <small>
        Rescue ·{" "}
        {c?.sample
          ? "Sample delivery · simulated"
          : "Personal record on this device"}
      </small>
      <h2>{c ? "Your case" : "What happened?"}</h2>
      {warning && <p role="alert">{warning}</p>}
      {!c?.sample ? (
        <button className="sample" onClick={example}>
          Try a sample delivery →
        </button>
      ) : (
        <button
          onClick={() => {
            generation.current++;
            stage("");
            warn("");
            set(saved.current);
          }}
        >
          ← Leave sample
        </button>
      )}
      <p aria-live="polite">{progress}</p>
      {!c ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              product = Number(f.get("product")),
              issue = String(f.get("issue")),
              hours = String(f.get("hours")),
              temp = String(f.get("temp")),
              days = [28, 21, 0, 30][product];
            const left = days * 24 - Number(hours);
            const mask = judge(
              0,
              temp ? Math.floor(Number(temp) * 100) : 500,
              0,
              Math.ceil(left * 3600),
              0,
              issue === "May have frozen" || (temp && Number(temp) <= 0)
                ? 1
                : issue !== "Left out" || !hours || !temp || !days
                  ? 16
                  : 0,
            );
            const result = mask ? status(mask) : "Within the limit as reported";
            const text =
              products[product] +
              " · " +
              issue +
              (temp ? " · " + temp + "°C" : "") +
              (hours ? " · " + hours + " hours out of refrigeration" : "");
            const date = String(f.get("date"));
            update({
              text,
              result,
              events: [
                {
                  seq: 1,
                  time: Date.now(),
                  type: "incident",
                  text,
                  source: "reported",
                },
              ],
              date,
              left: days ? Math.max(0, left) : null,
              days,
              policy: "",
              claim:
                "Hello, please review my shipment. I recorded the following details. " +
                text +
                (date ? " · Delivery " + date : "") +
                ". Could you advise on next steps and whether a replacement is available?",
              created: new Date().toLocaleString(),
            });
          }}
        >
          <label>
            Medicine
            <select name="product" required defaultValue="">
              <option disabled value="">
                Choose the exact product
              </option>
              {products.map((p, i) => (
                <option value={i} key={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <label>
            Incident
            <select name="issue">
              {events.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <div className="line">
            <label>
              Temperature (°C)
              <input
                name="temp"
                type="number"
                min="-100"
                max="120"
                step=".01"
                placeholder="Unknown"
              />
            </label>
            <label>
              Total hours out
              <input
                name="hours"
                type="number"
                min="0"
                step=".01"
                placeholder="Unknown"
              />
            </label>
          </div>
          <label>
            Delivered at (optional)
            <input type="datetime-local" name="date" />
          </label>
          <button className="primary" disabled={!judge}>
            Check my record
          </button>
        </form>
      ) : (
        <>
          <h3>{c.result}</h3>
          <p>{c.text}</p>
          <small>Grade C · Self-reported · {c.created}</small>
          <p>
            {c.result === "DO NOT USE"
              ? "Possible freezing. Don’t use it. Ask your pharmacist about replacement."
              : c.result === "HOLD"
                ? "Don’t use this yet. Your pharmacist needs to check it."
                : "Your reported time and temperature are within the selected limits."}
          </p>
          {c.result === "Within the limit as reported" && (
            <p>
              {c.days
                ? "Draft rule · " +
                  c.days +
                  " days total outside refrigeration up to 30°C. " +
                  c.left.toFixed(2) +
                  " hours left by your account."
                : "No checked rule for this product."}{" "}
            </p>
          )}
          <a
            href={
              "mailto:?subject=Please%20review%20my%20medicine&body=" +
              encodeURIComponent(c.text + " — " + c.result)
            }
          >
            Email a pharmacist
          </a>
          <label>
            Case status
            <select
              value={c.caseStatus || "open"}
              onChange={(e) =>
                update({
                  ...c,
                  caseStatus: e.target.value,
                  events: [
                    ...(c.events || []),
                    {
                      seq: (c.events?.length || 0) + 1,
                      time: Date.now(),
                      type: "status",
                      value: e.target.value,
                      source: "reported",
                    },
                  ],
                })
              }
            >
              {[
                "open",
                "drafted",
                "submitted",
                "replaced",
                "refunded",
                "cleared by pharmacist",
                "refused",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <button
            disabled={!!progress}
            onClick={() =>
              run({
                ...c,
                followUp: true,
                events: [
                  ...(c.events || []),
                  {
                    seq: (c.events?.length || 0) + 1,
                    time: Date.now(),
                    type: "follow_up_draft",
                    source: "reported",
                  },
                ],
              })
            }
          >
            Draft follow-up
          </button>
          {c.agentHold && (
            <p>Evidence gaps need review before this case can be resolved.</p>
          )}
          <button
            onClick={() =>
              navigator.geolocation.getCurrentPosition(
                async (p) => {
                  try {
                    const r = await fetch("/api/nearby", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        latitude: p.coords.latitude,
                        longitude: p.coords.longitude,
                      }),
                    });
                    if (!r.ok) throw Error();
                    setPlaces((await r.json()).places);
                  } catch {
                    warn(
                      "Nearby search unavailable. Contact your dispensing pharmacy.",
                    );
                  }
                },
                () => warn("Location access unavailable."),
              )
            }
          >
            Find nearby pharmacies
          </button>
          {places.length > 0 && (
            <>
              <p>Call to confirm storage and stock.</p>
              {places.map((p, i) => (
                <p key={i}>
                  <a
                    href={
                      "https://www.openstreetmap.org/?mlat=" +
                      p.latitude +
                      "&mlon=" +
                      p.longitude
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    {p.name}
                  </a>
                  {p.phone && <a href={"tel:" + p.phone}>{p.phone}</a>}
                </p>
              ))}
            </>
          )}
          <button
            onClick={() =>
              update({
                ...c,
                claim:
                  "Delivery " +
                  (c.date || "time unconfirmed") +
                  ": " +
                  c.text +
                  ". Please contact the dispensing pharmacy and arrange suitable storage while the shipment is reviewed.",
              })
            }
          >
            Draft courier intervention
          </button>
          <h3>Evidence review</h3>
          {c.ocr && (
            <details open>
              <summary>
                Keeper · Receipt text · {c.confidence}% OCR confidence
              </summary>
              <pre>{c.ocr}</pre>
            </details>
          )}
          {c.analysis && (
            <>
              <p>
                <b>Challenger</b> · {c.analysis.missing}
              </p>
              {c.sample && !(c.photos || []).some((p: any) => p.kind === "lot_number") && <button disabled={!!progress} onClick={addExampleLot}>Add requested lot evidence</button>}
              <small>
                Rescuer · {c.analysis.model} ·{" "}
                {((c.analysis.ms || 0) / 1000).toFixed(1)} s
              </small>
              <ol className="agent-flow" aria-label="Agent review steps">
                {(c.analysis.findings || []).map((f: any, i: number) => (
                  <li key={i}>
                    <b>{f.role}{f.round > 1 ? " · revised" : ""}</b>
                    <p>{f.summary}</p>
                    <small>{f.model} · entries {(f.citations || []).join(", ")}</small>
                    {(f.evidence || []).map((e: any, n: number) => <blockquote key={n}>Entry {e.seq}: “{e.quote}”</blockquote>)}
                  </li>
                ))}
              </ol>
              <details>
                <summary>Tools executed · {(c.analysis.trace || []).filter((t: any) => t.kind === "tool").length}</summary>
                {(c.analysis.trace || []).filter((t: any) => t.kind === "tool").map((t: any, i: number) => <div key={i}><b>{t.tool}</b><pre>{JSON.stringify(t.result, null, 2)}</pre></div>)}
              </details>
            </>
          )}
          {c.analysis?.trace && (
            <details>
              <summary>Agent prompts, citations and checks</summary>
              <pre>{JSON.stringify(c.analysis.trace, null, 2)}</pre>
            </details>
          )}
          <p>
            Photograph the parcel, ice packs, thermometer beside the pen,
            shipping label and lot number. {!photo && "Delivery photo missing."}
          </p>
          <fieldset disabled={!!progress}>
            <label>
              Additional evidence type
              <select id="evidence-kind" defaultValue="box">
                {[
                  "box",
                  "ice_packs",
                  "thermometer",
                  "shipping_label",
                  "lot_number",
                ].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Add evidence photo
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const blob = await uploadImage(file),
                      kind = (
                        document.getElementById(
                          "evidence-kind",
                        ) as HTMLSelectElement
                      ).value;
                    update({
                      ...c,
                      analysis: null,
                      photos: [...(c.photos || []), { kind, blob }],
                    });
                  } catch {
                    warn("Could not read this image");
                  }
                }}
              />
            </label>
            {(c.photos || []).map((p: any, i: number) => (
              <p key={i}>
                {p.kind}
                <button
                  onClick={() =>
                    update({
                      ...c,
                      analysis: null,
                      photos: c.photos.filter((_: any, j: number) => i !== j),
                    })
                  }
                >
                  Remove photo
                </button>
              </p>
            ))}
            <label>
              Read seller policy photo
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const image = await uploadImage(f),
                      r = await fetch("/api/photo", {
                        method: "POST",
                        body: image,
                      });
                    if (!r.ok) throw Error();
                    const d = await r.json();
                    update({
                      ...c,
                      policy: d.text,
                      confirmed: false,
                      analysis: null,
                    });
                    warn(
                      "Check the extracted policy against the image before confirming the deadline.",
                    );
                  } catch {
                    warn(
                      "Policy extraction unavailable. Paste the policy text.",
                    );
                  }
                }}
              />
            </label>
            <label>
              Delivery photo
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    update({
                      ...c,
                      analysis: null,
                      ocr: null,
                      photo: await uploadImage(file),
                    });
                  } catch {
                    warn("Could not read this photo. Choose a JPG or PNG.");
                  }
                }}
              />
            </label>
            {photo && (
              <img
                src={photo}
                alt="Delivery evidence"
                style={{ maxWidth: "100%" }}
              />
            )}
            <label>
              Seller policy
              <textarea
                value={c.policy}
                onChange={(e) =>
                  update({
                    ...c,
                    policy: e.target.value,
                    confirmed: false,
                    analysis: null,
                  })
                }
              />
            </label>
            <button
              className="primary"
              disabled={!!progress}
              onClick={() => run(c)}
            >
              Analyze evidence & draft claim
            </button>
            <label>
              Delivery time
              <input
                type="datetime-local"
                value={c.date || ""}
                onChange={(e) =>
                  update({
                    ...c,
                    date: e.target.value,
                    confirmed: false,
                    analysis: null,
                  })
                }
              />
            </label>
          </fieldset>
          {limit?.hours && limit.anchor === "delivery" && c.date ? (
            <>
              <p>“{limit.quote}”</p>
              {c.confirmed ? (
                <b>
                  {seconds > 0
                    ? Math.floor(seconds / 3600) +
                      "h " +
                      Math.floor((seconds % 3600) / 60) +
                      "m " +
                      (seconds % 60) +
                      "s left"
                    : "Reporting window elapsed"}
                </b>
              ) : (
                <button
                  onClick={() => {
                    confirmed.current = true;
                    update({ ...c, confirmed: true });
                  }}
                >
                  Confirm {limit.hours} hours from delivery
                </button>
              )}
            </>
          ) : (
            <p>{limit?.reason || "No delivery-based reporting deadline confirmed. Check the applicable terms with the seller."}</p>
          )}
          <fieldset disabled={!!progress}>
            <label>
              Claim draft
              <textarea
                rows={5}
                value={c.claim}
                onChange={(e) => update({ ...c, claim: e.target.value })}
              />
            </label>
          </fieldset>
          <p>Attach the report and photos in your email app before sending.</p>
          <a
            href={
              "mailto:?subject=Shipment%20review&body=" +
              encodeURIComponent(c.claim)
            }
          >
            Open email draft
          </a>
          <button
            onClick={async () => {
              try {
                download(
                  await pdfReport(await reportPayload(c)),
                  "vouch-report.pdf",
                );
              } catch {
                warn("Could not build the PDF");
              }
            }}
          >
            Download PDF report
          </button>
          <button
            onClick={async () => {
              try {
                const files = await claimBundle(c);
                const bundle = new File([files.zip], "vouch-claim.zip", {
                  type: "application/zip",
                });
                if (navigator.canShare?.({ files: [bundle] }))
                  await navigator.share({
                    files: [bundle],
                    title: "Vouch claim",
                    text: c.claim,
                  });
                else download(bundle, "vouch-claim.zip");
              } catch {
                warn("Could not share claim. Download the report instead.");
              }
            }}
          >
            Share claim & evidence
          </button>
          <button
            onClick={async () => {
              try {
                const payload = await reportPayload(c);
                const r = await fetch("/api/reports", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action: "create", payload }),
                });
                if (!r.ok) throw Error();
                update({ ...c, report: await r.json() });
              } catch {
                warn(
                  "Cloud report unavailable. The PDF can still be downloaded.",
                );
              }
            }}
          >
            Create private report link
          </button>
          {c.report && (
            <>
              <a
                href={"/review/" + c.report.read}
                target="_blank"
                rel="noreferrer"
              >
                Open pharmacist report
              </a>
              <button
                onClick={async () => {
                  await navigator.clipboard.writeText(
                    location.origin + "/review/" + c.report.read,
                  );
                  warn("Private report link copied.");
                }}
              >
                Copy report link
              </button>
              <button
                onClick={async () => {
                  const r = await fetch("/api/reports", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "revoke",
                      read: c.report.read,
                      manage: c.report.manage,
                    }),
                  });
                  if (r.ok) update({ ...c, report: null });
                  else warn("Could not revoke the report.");
                }}
              >
                Revoke report link
              </button>
            </>
          )}
          {!c.sample &&
            (remove ? (
              <div>
                <p>Delete the saved case and its photo from this device?</p>
                <button
                  onClick={() => {
                    generation.current++;
                    stage("");
                    update(null);
                    confirmRemoval(false);
                  }}
                >
                  Confirm deletion
                </button>
                <button onClick={() => confirmRemoval(false)}>Cancel</button>
              </div>
            ) : (
              <button onClick={() => confirmRemoval(true)}>Delete case</button>
            ))}
        </>
      )}
    </section>
  );
}
