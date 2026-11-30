const IDENTIFIERS = [
  { label: "email address", re: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi },
  { label: "URL", re: /https?:\/\/[^\s<>"']+/gi },
  { label: "phone number", re: /(?:\+\d[\d\s().-]{7,}\d)|(?:\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b)/g },
  { label: "long number", re: /\b\d{9,}\b/g }
];

export function scanIdentifiers(text) {
  const hits = [];
  for (const { label, re } of IDENTIFIERS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (!m[0]) { re.lastIndex++; continue; }
      if (hits.some((h) => m.index < h.end && m.index + m[0].length > h.start)) continue;
      hits.push({ start: m.index, end: m.index + m[0].length, label, value: m[0] });
    }
  }
  hits.sort((a, b) => a.start - b.start);
  let redacted = "";
  let at = 0;
  const findings = [];
  for (const hit of hits) {
    redacted += text.slice(at, hit.start) + `[REDACTED ${hit.label}]`;
    findings.push(hit.label);
    at = hit.end;
  }
  redacted += text.slice(at);
  return { findings, redacted };
}

export function extractJson(raw) {
  const cleaned = String(raw).trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  if (first < 0 || last <= first) return null;
  try { return JSON.parse(cleaned.slice(first, last + 1)); }
  catch { return null; }
}
