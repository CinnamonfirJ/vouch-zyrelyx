"use client";
import { useState, useEffect } from "react";
import {
  ArrowRight,
  Snowflake,
  Sun,
  ArrowUpRight,
  PackageOpen,
  LifeBuoy,
  Usb,
} from "lucide-react";
import "@fontsource-variable/manrope";
import Rescue from "./Rescue";
import Tracker from "./Tracker";
import PhoneBox from "./PhoneBox";
import Companion from "./Companion";
import AgentReview from "./AgentReview";
import { identity, sign, evaluate, status } from "../lib/log.mjs";

import Challenge, { Board } from "./Challenge";
import { names, trips } from "../lib/demo.mjs";
export default function Page() {
  const [page, go] = useState("Challenge"),
    [choice, choose] = useState(-1),
    [judge, setJudge] = useState<any>(),
    [logs, setLogs] = useState<any[]>([]),
    [error, err] = useState(""),
    [sample, trySample] = useState(0);
  useEffect(() => {
    if (process.env.NODE_ENV === "production")
      navigator.serviceWorker?.register("/sw.js");
    async function init() {
      const { instance } = await WebAssembly.instantiate(
        await (await fetch("/rules.wasm")).arrayBuffer(),
      );
      const rule = instance.exports.judge;
      setJudge(() => rule);
      const key = await identity();
      setLogs(
        await Promise.all(
          trips.map(async (values) => {
            const id = crypto.randomUUID(),
              rows = await sign(key, id, values);
            return {
              id,
              key,
              rows,
              ...(await evaluate(rule, key, id, rows, values.length)),
            };
          }),
        ),
      );
    }
    init().catch(() =>
      err(
        "Could not verify the demo. Use localhost or HTTPS and reload. Access stays blocked.",
      ),
    );
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [choice, page]);
  const selected = logs[choice];
  return (
    <>
      <header>
        <nav>
          <button
            className="brand"
            onClick={() => {
              choose(-1);
              go("Challenge");
            }}
          >
            <img src="/mark.svg" width="34" alt="" />
            Vouch
          </button>
          {[
            "Challenge",
            "Rescue",
            "Medicine",
            "Phone logger",
            "Connect box",
            "Agents",
          ].map((name, i) => {
            const Icon = [
              PackageOpen,
              LifeBuoy,
              PackageOpen,
              PackageOpen,
              Usb,
              PackageOpen,
            ][i];
            return (
              <button
                key={name}
                className={name === "Connect box" ? "connect" : "tab"}
                aria-current={page === name ? "page" : undefined}
                onClick={() => {
                  if (name === "Challenge" && page === name) choose(-1);
                  go(name);
                }}
              >
                <Icon />
                {name}
              </button>
            );
          })}
        </nav>
      </header>
      <main>
        {error && <p role="alert">{error}</p>}
        <div hidden={page !== "Rescue"}>
          <Rescue judge={judge} sample={sample} />
        </div>
        {page === "Medicine" && <Tracker />}
        {page === "Phone logger" && <PhoneBox />}
        {page === "Agents" && <AgentReview />}
        {page === "Connect box" && (
          <>
            <Board />
            <section className="panel">
              <h3>Run without hardware</h3>
              <p>
                Replay a signed, simulated journey and test the same C++ rules
                in this browser.
              </p>
              {names.map((name, i) => (
                <button
                  key={name}
                  disabled={!logs.length}
                  onClick={() => {
                    choose(i);
                    go("Challenge");
                  }}
                >
                  {name} →
                </button>
              ))}
            </section>
            <Companion judge={judge} />
          </>
        )}
        {page === "Challenge" &&
          (choice < 0 ? (
            <section className="center">
              <h1>
                Which would you <em>inject?</em>
              </h1>
              <p>
                Three boxes just arrived. Choose one to see its temperature
                history.
              </p>
              <div className="grid">
                {names.map((name, i) => (
                  <button
                    key={name}
                    className={"box " + ["warm", "cold", "stable"][i]}
                    onClick={() => choose(i)}
                    disabled={!logs.length}
                  >
                    <span className="code">
                      {i ? <Snowflake /> : <Sun />}Box {["A", "B", "C"][i]}
                    </span>
                    <strong>
                      {name}
                      <ArrowUpRight className="next" />
                    </strong>
                  </button>
                ))}
              </div>
              <button className="rescue" onClick={() => go("Rescue")}>
                <LifeBuoy />
                Something happened to my medicine
                <ArrowRight />
              </button>
              <button
                onClick={() => {
                  trySample((n) => n + 1);
                  go("Rescue");
                }}
              >
                Try a sample delivery →
              </button>
              <Board open={() => go("Connect box")} />
            </section>
          ) : (
            selected && (
              <Challenge
                key={choice}
                {...{ choice, choose, judge, logs, go }}
              />
            )
          ))}
      </main>
    </>
  );
}
function LegacySerial() {
  const [port, connect] = useState<any>(),
    [log, show] = useState(""),
    [busy, set] = useState(false);
  useEffect(
    () => () => {
      port?.reader.cancel();
    },
    [port],
  );
  async function pair() {
    try {
      const p = await (navigator as any).serial.requestPort();
      await p.open({ baudRate: 115200 });
      const reader = p.readable.getReader(),
        decoder = new TextDecoder();
      connect({ p, reader });
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          show((s) => (s + decoder.decode(value)).slice(-16000));
        }
      } finally {
        reader.releaseLock();
        await p.close();
        connect(null);
      }
    } catch {
      show(
        "Connection unavailable. Use desktop Chrome or Edge with the USB bench firmware.",
      );
    }
  }
  async function send(lines: string[]) {
    set(true);
    try {
      const writer = port.p.writable.getWriter();
      try {
        for (const line of lines)
          await writer.write(new TextEncoder().encode(line + "\n"));
      } finally {
        writer.releaseLock();
      }
    } catch {
      show("USB write failed. Reconnect the board.");
    } finally {
      set(false);
    }
  }
  return (
    <section className="panel">
      <small>USB serial · Simulated temperatures</small>
      <h2>ESP32 bench</h2>
      <p>
        Replay starts a new simulated shipment. The board signs each event and
        returns its own decision.
      </p>
      {!port ? (
        <button className="primary" onClick={pair}>
          Connect via USB
        </button>
      ) : (
        <>
          {names.map((n, i) => (
            <button
              disabled={busy}
              key={i}
              onClick={() =>
                send([
                  "START_SHIPMENT",
                  ...(trips[i] ?? [4, 5, 6]).map(
                    (t) => "REPLAY " + Math.round(t * 100),
                  ),
                  "REQUEST_OPEN",
                ])
              }
            >
              {n}
            </button>
          ))}
          {["REQUEST_OPEN", "HOLD", "SYNC"].map((c) => (
            <button disabled={busy} key={c} onClick={() => send([c])}>
              {c}
            </button>
          ))}
          <button onClick={() => port.reader.cancel()}>Disconnect</button>
        </>
      )}
      {log && <pre>{log}</pre>}
    </section>
  );
}
