import { useEffect, useRef, useState } from "react";
import { load, save } from "../lib/storage";
import {
  persistentIdentity,
  publicPoint,
  appendSigned,
  verifyJourney,
} from "../lib/evidence.mjs";
export default function PhoneBox() {
  const [rows, set] = useState<any[]>([]),
    [active, start] = useState(false),
    [message, tell] = useState(""),
    [synced, mark] = useState(0);
  const session = useRef<any>(undefined),
    queue = useRef(Promise.resolve()),
    lastMotion = useRef(0),
    wake = useRef<any>(undefined);
  useEffect(() => {
    load("phone").then((s) => {
      if (s) {
        session.current = s;
        set(s.rows);
        mark(s.synced || 0);
      }
    });
    return () => {
      wake.current?.release();
    };
  }, []);
  function append(type: string, value: number | null, detail = "") {
    queue.current = queue.current
      .then(async () => {
        const s = session.current;
        if (!s) return;
        const key = await persistentIdentity(load, save);
        const row = await appendSigned(key, s.rows.at(-1), {
          device_id: s.id,
          shipment: s.shipment,
          boot_id: 1,
          time: Math.floor(Date.now() / 1000),
          time_trust: "phone",
          type,
          value,
          source: type === "weather" ? "estimated" : "reported",
          detail,
        });
        s.rows.push(row);
        await save("phone", s);
        set([...s.rows]);
      })
      .catch(() => tell("Could not save event. Recording needs attention."));
  }
  async function begin() {
    const key = await persistentIdentity(load, save),
      point = await publicPoint(key);
    if (!session.current)
      session.current = {
        id: "phone_" + point.slice(-12),
        shipment: crypto.randomUUID(),
        point,
        rows: [],
        synced: 0,
      };
    const Motion = DeviceMotionEvent as any;
    if (
      Motion.requestPermission &&
      (await Motion.requestPermission()) !== "granted"
    ) {
      tell("Motion permission was declined.");
      return;
    }
    append("recording_start", null);
    try {
      wake.current = await (navigator as any).wakeLock?.request("screen");
    } catch {}
    start(true);
    tell(
      "Recording while this page is visible. Backgrounding or screen sleep creates a gap.",
    );
  }
  useEffect(() => {
    if (!active) return;
    const motion = (e: DeviceMotionEvent) => {
      if (Date.now() - lastMotion.current < 1000) return;
      lastMotion.current = Date.now();
      const a = e.accelerationIncludingGravity;
      if (a)
        append(
          "movement",
          Math.round(Math.hypot(a.x || 0, a.y || 0, a.z || 0) * 100),
          "hundredths m/s2",
        );
    };
    const visibility = () => {
      if (document.hidden) append("gap", 1, "page hidden");
      else append("resume", null);
    };
    const id = setInterval(() => append("heartbeat", null), 30000);
    window.addEventListener("devicemotion", motion);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      clearInterval(id);
      window.removeEventListener("devicemotion", motion);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [active]);
  async function sync() {
    await queue.current;
    const s = session.current;
    if (!s) return;
    const checked = await verifyJourney(
      s.rows,
      s.point,
      s.shipment,
      s.rows.length,
    );
    if (checked.errors.some((e) => e.reason.startsWith("Invalid"))) {
      tell("Local signature or continuity check failed. Inspect the timeline.");
      return;
    }
    try {
      for (let offset = s.synced || 0; offset < s.rows.length; offset += 20) {
        const res = await fetch("/api/sync", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(s.token ? { Authorization: "Bearer " + s.token } : {}),
          },
          body: JSON.stringify({
            point: s.point,
            device_id: s.id,
            shipment: s.shipment,
            entries: s.rows.slice(offset, offset + 20),
          }),
        });
        if (!res.ok) throw Error();
        const result = await res.json();
        s.token = result.token || s.token;
        s.synced = Math.min(offset + 20, s.rows.length);
        mark(s.synced);
        await save("phone", s);
      }
      tell("All phone events synced in order.");
    } catch {
      tell("Sync unavailable. Your signed events remain on this phone.");
    }
  }
  useEffect(() => {
    const online = () => sync();
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, []);
  return (
    <section className="panel">
      <small>Phone as box</small>
      <h2>Record the journey</h2>
      <p>
        Motion and location come from your phone. Temperature from weather is an
        estimate. Keep this page open and the screen awake.
      </p>
      <button
        className="primary"
        onClick={
          active
            ? () => {
                append("recording_stop", null);
                start(false);
                wake.current?.release();
              }
            : begin
        }
      >
        {active ? "Stop recording" : "Start recording"}
      </button>
      <button onClick={sync}>
        Sync {Math.max(0, rows.length - synced)} pending events
      </button>
      <button
        onClick={() =>
          navigator.geolocation.getCurrentPosition(
            async (position) => {
              const { latitude, longitude } = position.coords;
              append(
                "location",
                null,
                latitude.toFixed(3) + "," + longitude.toFixed(3),
              );
              try {
                const r = await fetch(
                  "https://api.open-meteo.com/v1/forecast?latitude=" +
                    latitude +
                    "&longitude=" +
                    longitude +
                    "&current=temperature_2m",
                );
                const d = await r.json();
                append(
                  "weather",
                  d.current.temperature_2m,
                  "outside estimate only",
                );
              } catch {
                tell("Weather unavailable. No temperature estimate recorded.");
              }
            },
            () => tell("Location unavailable."),
          )
        }
      >
        Add location & weather estimate
      </button>
      <p aria-live="polite">{message}</p>
      <p>
        {rows.length} signed entries · {synced} synced
      </p>
      <details>
        <summary>Signed timeline</summary>
        <pre>{JSON.stringify(rows, null, 2)}</pre>
      </details>
    </section>
  );
}
