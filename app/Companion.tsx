import jsQR from "jsqr";
import QRCode from "qrcode";
import { useState, useRef, useEffect } from "react";
import { BoxConnection } from "../lib/box-connection";
import { load, save } from "../lib/storage";
import {
  evaluateJourney,
  importPoint,
  unhex,
  bytes,
} from "../lib/evidence.mjs";
import { status } from "../lib/log.mjs";
export default function Companion({ judge }: { judge: any }) {
  const [qr,setQR]=useState(""),[scanned,setScanned]=useState("");
  const link = useRef<BoxConnection>(undefined),
    [hello, setHello] = useState<any>(),
    [pin, setPin] = useState(""),
    [token, setToken] = useState(""),
    [message, tell] = useState(""),
    [rows, setRows] = useState<any[]>([]),
    [check, setCheck] = useState<any>(),
    [busy, setBusy] = useState(false),
    [trusted, trust] = useState(false),
    [profile, setProfile] = useState(""),
    [override, setOverride] = useState("");
  useEffect(
    () => () => {
      link.current?.close();
    },
    [],
  );
  async function connect(kind: string) {
    try {
      const box = new BoxConnection();
      if (kind === "bluetooth") await box.bluetooth();
      else await box.usb();
      link.current = box;
      const h = await box.command({ command: "HELLO" });
      if(scanned&&h.public_key!==scanned)throw Error("QR identity does not match connected board");
      setHello(h);
      setQR(await QRCode.toDataURL(JSON.stringify({device_id:h.device_id,point:h.public_key})));
      const prior = await load("pair-" + h.device_id);
      if (prior && prior.point !== h.public_key)
        throw Error("Board identity changed. Do not pair.");
      trust(!!prior);
      setToken(prior?.token || "");
      tell(
        "Compare the public identity with the board, then enter its displayed pairing PIN.",
      );
    } catch (e: any) {
      tell(e.message);
    }
  }
  async function cmd(command: string, extra: any = {}) {
    if (!link.current) return;
    setBusy(true);
    try {
      const r = await link.current.command({ command, token, ...extra });
      if (r.error) throw Error(r.error);
      return r;
    } catch (e: any) {
      tell(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function sync() {
    const entries: any[] = [];
    let offset = 0,
      total = 1;
    while (offset < total) {
      const res = await cmd("SYNC", { offset });
      if (!res) break;
      entries.push(...res.entries);
      total = res.total;
      if (res.next <= offset) break;
      offset = res.next;
    }
    setRows(entries);
    if (entries.length) {
      const verified = await evaluateJourney(
        judge,
        entries,
        hello.public_key,
        entries[0].shipment,
        total,
        28 * 86400,
        hello.mode === "simulated",
      );
      setCheck(verified);
      await save("box-log", {
        point: hello.public_key,
        rows: entries,
        check: verified,
      });
    }
  }
  return (
    <section className="panel">
      <small>Box companion</small>
      <h2>Connect the ESP32</h2>
      <label>Scan a box identity QR image<input type="file" accept="image/*" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;const u=URL.createObjectURL(f);try{const image=new Image();image.src=u;await image.decode();const canvas=document.createElement("canvas");canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext("2d")!;ctx.drawImage(image,0,0);const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);const decoded=jsQR(pixels.data,pixels.width,pixels.height);if(!decoded)throw Error();const value=JSON.parse(decoded.data);await importPoint(value.point);setScanned(value.point);tell("QR read. Connect the box to verify its identity.")}catch{tell("Could not read a Vouch identity QR.")}finally{URL.revokeObjectURL(u)}}}/></label>
      {!hello ? (
        <>
          <button onClick={() => connect("bluetooth")}>
            Pair by Bluetooth
          </button>
          <button onClick={() => connect("usb")}>Connect USB</button>
          <p>
            Chrome on Android or desktop supports BLE. On iPhone, use the Wi-Fi
            relay status shown above.
          </p>
        </>
      ) : (
        <>
          <p>
            {hello.device_id} · {hello.mode}
          </p>
          {qr&&<img src={qr} alt="Box public identity QR" width="190"/>}
          <details>
            <summary>Board public identity</summary>
            <pre>{hello.public_key}</pre>
          </details>
          {!trusted && (
            <button onClick={() => trust(true)}>
              Identity matches the board
            </button>
          )}
          <label>
            Pairing PIN
            <input
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              inputMode="numeric"
            />
          </label>
          <button
            disabled={!trusted || busy || pin.length !== 6}
            onClick={async () => {
              const r = await cmd("PAIR", { pin });
              if (r?.token) {
                setToken(r.token);
                await save("pair-" + hello.device_id, {
                  point: hello.public_key,
                  token: r.token,
                });
                tell("Paired. Set time and load a profile.");
              }
            }}
          >
            Pair
          </button>
          <button
            disabled={!token || busy}
            onClick={() =>
              cmd("TIME_SET", { time: Math.floor(Date.now() / 1000) })
            }
          >
            Set phone time
          </button>
          <label>
            Reviewed signed profile JSON
            <textarea
              value={profile}
              onChange={(e) => setProfile(e.target.value)}
              placeholder="Paste the signed medicine file"
            />
          </label>
          <button
            disabled={!token || busy}
            onClick={async () => {
              try {
                const p =
                  hello.mode === "simulated" && !profile
                    ? "demo"
                    : JSON.parse(profile);
                await cmd("START_SHIPMENT", {
                  shipment: crypto.randomUUID(),
                  profile: p,
                });
                await sync();
              } catch {
                tell("Invalid profile JSON");
              }
            }}
          >
            Start shipment
          </button>
          <button disabled={!token || busy} onClick={sync}>
            Sync & verify log
          </button>
          <button
            disabled={busy}
            onClick={async () => {
              const r = await cmd("REQUEST_OPEN");
              if (r)
                tell(r.state + " · " + (r.opened ? "Opened once" : "Locked"));
              await sync();
            }}
          >
            Request opening
          </button>
          <button
            disabled={busy}
            onClick={() => cmd("HOLD", { reason: "User concern" })}
          >
            Request hold
          </button>
          {hello.mode === "simulated" && (
            <label>
              Bench temperature (°C)
              <input
                type="number"
                step=".01"
                onKeyDown={async (e) => {
                  if (e.key === "Enter") {
                    await cmd("REPLAY", {
                      value: Math.round(Number(e.currentTarget.value) * 100),
                    });
                    await sync();
                  }
                }}
              />
              <small>Press Enter to record this simulated sample.</small>
            </label>
          )}
          <label>
            Signed pharmacist decision
            <textarea
              value={override}
              onChange={(e) => setOverride(e.target.value)}
            />
          </label>
          <button
            disabled={busy || !override}
            onClick={async () => {
              try {
                const r = await cmd("OVERRIDE", JSON.parse(override));
                if (r)
                  tell(
                    r.accepted
                      ? "Signed override consumed"
                      : "Override rejected",
                  );
              } catch {
                tell("Invalid decision JSON");
              }
            }}
          >
            Submit signed decision
          </button>
          {check && (
            <>
              <h3>{status(check.mask)}</h3>
              <p>
                {check.valid
                  ? "Every signature verified"
                  : "Evidence needs review"}
              </p>
              {check.errors.map((e: any, i: number) => (
                <p key={i}>
                  Entry #{e.seq} · {e.reason}
                </p>
              ))}
            </>
          )}
          <details>
            <summary>{rows.length} signed entries</summary>
            <pre>{JSON.stringify(rows, null, 2)}</pre>
          </details>
          <button
            onClick={async () => {
              await link.current?.close();
              setHello(null);
            }}
          >
            Disconnect
          </button>
        </>
      )}
      <p aria-live="polite">{message}</p>
    </section>
  );
}
