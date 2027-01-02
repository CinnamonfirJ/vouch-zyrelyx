import { useState } from "react";
import { load, save } from "../lib/storage";
export default function AgentReview() {
  const [output, set] = useState<any>(),
    [busy, work] = useState(false),
    [error, tell] = useState("");
  return (
    <section className="panel">
      <small>Keeper · Rescuer · Challenger</small>
      <h2>Evidence review</h2>
      <p>
        Run the loop on your synced box journey or phone record. Each conclusion
        must cite an entry.
      </p>
      <button
        disabled={busy}
        onClick={async () => {
          work(true);
          tell("");
          try {
            const box = await load("box-log"),
              phone = await load("phone"),
              rows = box?.rows || phone?.rows;
            if (!rows?.length) throw Error("Record or sync a journey first");
            const r = await fetch("/api/agents", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                entries: rows.slice(-400),
                missing: box?.check?.errors?.map((e: any) => e.reason) || [],
              }),
            });
            if (!r.ok) throw Error("Review unavailable");
            const result = await r.json();
            set(result);
            if (result.hold) {
              await save("agent-hold", {
                at: Date.now(),
                reason: "Unresolved evidence concern",
              });
              const pair = box?.rows?.[0]?.device_id
                ? await load("pair-" + box.rows[0].device_id)
                : null;
              if (pair)
                await fetch("/api/board/request", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ command: "HOLD", device_id: rows[0].device_id, shipment: rows[0].shipment }),
                }).catch(() => {});
            }
          } catch (e: any) {
            tell(e.message);
          } finally {
            work(false);
          }
        }}
      >
        Run evidence review
      </button>
      <p>{error}</p>
      {output && (
        <>
          {output.hold && <h3>Unresolved concerns · HOLD</h3>}
          {output.findings.map((f: any, i: number) => (
            <article key={i}>
              <h3>
                {f.role} · round {f.round}
              </h3>
              <p>{f.summary}</p>
              <small>
                {f.model} · entries {f.citations.join(", ")}
              </small>
              {f.concerns.map((v: string, j: number) => (
                <p key={j}>{v}</p>
              ))}
              {f.actions.map((v: string, j: number) => (
                <p key={j}>{v}</p>
              ))}
            </article>
          ))}
          <details>
            <summary>Prompts, tool results and rejected outputs</summary>
            <pre>{JSON.stringify(output.trace, null, 2)}</pre>
          </details>
        </>
      )}
    </section>
  );
}
