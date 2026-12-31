import {uploadImage} from '../lib/photo-client';
import { useState, useEffect, useRef } from "react";
import { deadline, status } from "../lib/log.mjs";
const products = [
  "Wegovy single-dose pen, cap on",
  "Zepbound single-dose pen or vial",
  "Ozempic or other product",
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
      }
      if (token !== generation.current) return;
      stage("Challenger · Checking proof and seller terms…");
      const info = {
        incident: data.text,
        delivery: data.date,
        receipt: ocr || "No readable receipt",
      };
      update({ ...data, ocr, confidence });
      stage("Challenger & Rescuer · Checking proof and preparing a claim…");
      const result = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: "rescue",
          localOnly: !data.sample,
          message: data.policy,
          evidence: info,
        }),
      });
      if (!result.ok) throw Error();
      const analysis = await result.json();
      if (token === generation.current)
        update({
          ...data,
          ocr,
          confidence,
          analysis,
          claim: analysis.claim,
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
  useEffect(() => {
    if (sample) example();
  }, [sample]);
  const limit =
      deadline(c?.analysis?.deadlineQuote || "") || deadline(c?.policy || ""),
    seconds =
      limit && c?.date
        ? Math.ceil((Date.parse(c.date) + limit.hours * 3600000 - time) / 1000)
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
              days = [28, 21, 0][product];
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
              <small>
                Rescuer · {c.analysis.model} ·{" "}
                {(c.analysis.ms / 1000).toFixed(1)} s
              </small>
            </>
          )}
          <p>
            Photograph the parcel, ice packs, thermometer beside the pen,
            shipping label and lot number. {!photo && "Delivery photo missing."}
          </p>
          <fieldset disabled={!!progress}>
            <label>
              Delivery photo
              <input
                type="file"
                accept="image/*"
                onChange={async e=>{
 const file=e.target.files?.[0];if(!file)return;
 try{update({...c,analysis:null,ocr:null,photo:await uploadImage(file)})}
 catch{warn("Could not read this photo. Choose a JPG or PNG.")}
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
          {limit && c.date ? (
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
            <p>No confirmed deadline. Report the issue today.</p>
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
          <button onClick={() => window.print()}>Print / Save PDF</button>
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
