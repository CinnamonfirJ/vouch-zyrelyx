import { PDFDocument, StandardFonts } from "pdf-lib";
import JSZip from "jszip";
import { load } from "./storage";
const ascii = (s: any) => String(s ?? "").replace(/[^\x20-\x7e\n]/g, " ");
export function download(blob: Blob, name: string) {
  const a = document.createElement("a"),
    u = URL.createObjectURL(blob);
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 10000);
}
export async function reportPayload(c: any) {
  const box = await load("box-log");
  const images = await Promise.all(
    [
      ...(c.photos || []),
      ...(c.photo ? [{ kind: "delivery", blob: c.photo }] : []),
    ].map(async (p) => ({
      kind: p.kind,
      data: await new Promise<string>((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.readAsDataURL(p.blob);
      }),
    })),
  );
  return {
    text: c.text,
    result: c.result,
    created: c.created,
    policy: c.policy,
    deadline: c.analysis?.deadlineQuote || "",
    claim: c.claim,
    images,
    timeline: c.events || [],
    evidence: c.ocr || "",
    grade: "Reported / photographed",
    ...(box?.rows?.length
      ? {
          box: {
            device_id: box.rows[0].device_id,
            shipment: box.rows[0].shipment,
            tip: box.rows.at(-1).hash,
          },
          signedLog: box.rows,
          point: box.point,
        }
      : {}),
  };
}
export async function pdfReport(payload: any) {
  const pdf = await PDFDocument.create(),
    font = await pdf.embedFont(StandardFonts.Helvetica);
  let page = pdf.addPage(),
    y = 790;
  const line = (text: any) => {
    for (const s of ascii(text).split("\n")) {
      const words = s.match(/.{1,85}(?:\s|$)|.{1,85}/g) || [""];
      for (const chunk of words) {
        if (y < 55) {
          page = pdf.addPage();
          y = 790;
        }
        page.drawText(chunk.trim(), { x: 40, y, size: 10, font });
        y -= 15;
      }
    }
  };
  for (const [key, value] of Object.entries(payload))
    if (typeof value === "string") {
      line(key.toUpperCase());
      line(value);
      y -= 10;
    }
  for (const image of payload.images || []) {
    try {
      const imageData = image.data.split(",")[1],
        buffer = Uint8Array.from(atob(imageData), (v) => v.charCodeAt(0));
      const img = image.data.includes("image/png")
        ? await pdf.embedPng(buffer)
        : await pdf.embedJpg(buffer);
      const p = pdf.addPage();
      p.drawText(ascii(image.kind), { x: 40, y: 800, size: 14, font });
      const factor = Math.min(510 / img.width, 700 / img.height);
      p.drawImage(img, {
        x: 40,
        y: 70,
        width: img.width * factor,
        height: img.height * factor,
      });
    } catch {}
  }
  return new Blob([new Uint8Array(await pdf.save())], {
    type: "application/pdf",
  });
}
export async function claimBundle(c: any) {
  const payload = await reportPayload(c),
    pdf = await pdfReport(payload),
    zip = new JSZip();
  zip.file("pharmacist-report.pdf", pdf);
  zip.file("claim.txt", c.claim || "");
  zip.file(
    "timeline.json",
    JSON.stringify({ ...payload, images: undefined }, null, 2),
  );
  for (const [i, p] of payload.images.entries())
    zip.file(
      i + "-" + p.kind + (p.data.includes("image/png") ? ".png" : ".jpg"),
      p.data.split(",")[1],
      { base64: true },
    );
  return { pdf, zip: await zip.generateAsync({ type: "blob" }) };
}
