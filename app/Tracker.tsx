import { useEffect, useRef, useState } from "react";
import { load, save } from "../lib/storage";
import { products } from "../lib/products.mjs";
import { uploadImage } from "../lib/photo-client";
export default function Tracker() {
  const [record, set] = useState<any>(),
    [message, tell] = useState(""),
    [now, tick] = useState(Date.now()),
    [candidate, confirm] = useState<string>();
  const current = useRef<any>(undefined),
    queue = useRef(Promise.resolve());
  useEffect(() => {
    load("medicine").then((v) => {
      current.current = v;
      set(v);
    });
    const i = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);
  function update(v: any) {
    current.current = v;
    set(v);
    queue.current = queue.current.then(() => save("medicine", v));
  }
  const p = products.find((p) => p.id === record?.product),
    used =
      (record?.seconds || 0) +
      (record?.out ? Math.max(0, (now - record.out) / 1000) : 0);
  const elapsedUse = record?.firstUse ? (now - record.firstUse) / 1000 : 0;
  const remaining = p?.days
    ? Math.max(
        0,
        Math.min(
          p.days * 86400 - used,
          p.firstUseDays && record?.firstUse
            ? p.firstUseDays * 86400 - elapsedUse
            : Infinity,
        ),
      )
    : 0;
  useEffect(() => {
    if (!record || !p?.days || remaining > 3600 || record.reminded) return;
    update({ ...record, reminded: true });
    tell("Storage time is nearly used up. Arrange pharmacist review.");
    if ("Notification" in window && Notification.permission === "granted")
      new Notification("Vouch storage reminder", {
        body: "Check your recorded storage budget.",
      });
  }, [Math.floor(remaining / 60)]);
  return (
    <section className="panel">
      <small>Personal storage record</small>
      <h2>My medicine</h2>
      <label>
        Exact product
        <select
          value={record?.product || ""}
          onChange={(e) =>
            update({ product: e.target.value, seconds: 0, events: [] })
          }
        >
          <option value="">Choose a medicine</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Read carton photo
        <input
          type="file"
          accept="image/*"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              tell("Reading carton…");
              const img = await uploadImage(f),
                r = await fetch("/api/photo", { method: "POST", body: img });
              if (!r.ok) throw Error();
              const d = await r.json();
              tell(d.text + " — confirm the exact presentation above.");
            } catch {
              tell(
                "Could not read this carton. Select the exact product manually.",
              );
            }
          }}
        />
      </label>
      {record && (
        <>
          <h3>{record.out ? "Out of fridge" : "In fridge"}</h3>
          <p>
            {p?.days
              ? (remaining / 3600).toFixed(2) +
                " hours of reported budget remaining"
              : "No checked product profile. Pharmacist review required."}
          </p>
          <progress
            max={p?.days ? p.days * 86400 : 1}
            value={Math.min(used, p?.days ? p.days * 86400 : 1)}
          />
          <p>Cumulative time out · {(used / 3600).toFixed(2)} hours</p>
          <button
            className="primary"
            onClick={() => {
              const r = current.current;
              update({
                ...r,
                out: r.out ? null : Date.now(),
                seconds: r.out
                  ? r.seconds + (Date.now() - r.out) / 1000
                  : r.seconds,
                events: [
                  ...r.events,
                  {
                    type: r.out ? "back_in_fridge" : "out_of_fridge",
                    time: Date.now(),
                    source: "reported",
                  },
                ],
              });
            }}
          >
            {record.out ? "Back in fridge" : "Out of fridge"}
          </button>
          {p?.firstUseDays && !record.firstUse && (
            <button
              onClick={() =>
                update({
                  ...record,
                  firstUse: Date.now(),
                  events: [
                    ...record.events,
                    { type: "first_use", time: Date.now(), source: "reported" },
                  ],
                })
              }
            >
              Record first use
            </button>
          )}
          <button
            onClick={async () => {
              if ("Notification" in window)
                tell(
                  "Reminders " +
                    (await Notification.requestPermission()) +
                    ". Reopen Vouch to refresh the budget.",
                );
            }}
          >
            Enable reminders
          </button>
          <h3>Thermometer evidence</h3>
          <label>
            Upload thermometer photo
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  const img = await uploadImage(f);
                  const r = await fetch("/api/photo", {
                    method: "POST",
                    body: img,
                  });
                  if (!r.ok) throw Error();
                  const d = await r.json(),
                    match = d.text.match(
                      /(-?\d{1,2}(?:[.,]\d+)?)\s*(?:°\s*)?C\b/i,
                    );
                  confirm(match?.[1]?.replace(",", "."));
                  update({ ...current.current, thermometer: img });
                  tell(
                    match
                      ? "Confirm the reading against your photo."
                      : "Enter and confirm the thermometer reading manually.",
                  );
                } catch {
                  tell(
                    "Photo recognition unavailable. Enter the reading manually.",
                  );
                }
              }}
            />
          </label>
          <input
            aria-label="Confirmed thermometer reading"
            type="number"
            step=".01"
            value={candidate ?? ""}
            onChange={(e) => confirm(e.target.value)}
          />
          <button
            disabled={candidate === undefined || candidate === ""}
            onClick={() => {
              update({
                ...record,
                events: [
                  ...record.events,
                  {
                    type: "reading",
                    time: Date.now(),
                    value: Number(candidate),
                    source: "photographed",
                  },
                ],
              });
              confirm(undefined);
              tell("Photographed reading recorded.");
            }}
          >
            Confirm reading
          </button>
          <details>
            <summary>Storage timeline</summary>
            {record.events.map((e: any, i: number) => (
              <p key={i}>
                #{i + 1} · {new Date(e.time).toLocaleString()} · {e.type}{" "}
                {e.value ?? ""} · {e.source}
              </p>
            ))}
          </details>
        </>
      )}
      <p aria-live="polite">{message}</p>
    </section>
  );
}
