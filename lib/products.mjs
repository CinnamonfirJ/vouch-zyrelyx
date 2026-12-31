export const products = [
  {
    id: "wegovy-single",
    name: "Wegovy single-dose pen, cap on",
    days: 28,
    firstUseDays: 0,
    source:
      "https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/218316s012lbl.pdf",
  },
  {
    id: "zepbound-single",
    name: "Zepbound single-dose pen or vial",
    days: 21,
    firstUseDays: 0,
    source: "https://pi.lilly.com/us/zepbound-us-mg.pdf",
  },
  {
    id: "zepbound-multi",
    name: "Zepbound KwikPen or multi-dose vial",
    days: 30,
    firstUseDays: 30,
    source: "https://pi.lilly.com/us/zepbound-us-mg.pdf",
  },
  {
    id: "other",
    name: "Ozempic or other product",
    days: 0,
    firstUseDays: 0,
    source: "",
  },
];
export function reportedResult(judge, input) {
  const p = products.find((p) => p.id === input.product);
  const t = Number(input.temperature),
    h = Number(input.hours);
  const missing =
    input.temperature === "" ||
    input.hours === "" ||
    !Number.isFinite(t) ||
    !Number.isFinite(h) ||
    h < 0;
  const flags = input.frozen
    ? 1
    : !p?.days || missing || input.incident !== "Left out"
      ? 16
      : 0;
  const remaining = p?.days ? p.days * 86400 - h * 3600 : 0;
  const mask = judge(
    0,
    Number.isFinite(t) ? Math.round(t * 100) : 500,
    0,
    p?.days ? Math.ceil(remaining) : 1,
    0,
    flags,
  );
  return { mask, remaining: Math.max(0, remaining), product: p };
}
