import { firebaseConfig, recaptchaSiteKey } from "./config.js";
import { scanIdentifiers, extractJson } from "./helpers.js";

const mockMode = new URLSearchParams(location.search).has("mock");
const api = mockMode
  ? await import("./tests/mock-firebase.js")
  : await import("./vendor/firebase.bundle.js");

const TOKEN_KEY = "boundary.appCheckDebugToken";
const HISTORY_KEY = "boundary.history";
const MAX_HISTORY = 20;

const $ = (id) => document.getElementById(id);
const els = {
  draft: $("draftInput"),
  rules: $("rulesInput"),
  charCount: $("charCount"),
  modeHint: $("modeHint"),
  checkBtn: $("checkBtn"),
  working: $("working"),
  notice: $("notice"),
  empty: $("emptyState"),
  result: $("result"),
  routeBadge: $("routeBadge"),
  routeNote: $("routeNote"),
  violations: $("violations"),
  safeText: $("safeText"),
  receipt: $("receipt"),
  stamp: $("resultStamp"),
  history: $("historyList"),
  clearHistory: $("clearHistory"),
  loadSample: $("loadSample"),
  preflightTop: $("preflightTop"),
  preflightResult: $("preflightResult"),
  tokenForm: $("tokenForm"),
  tokenInput: $("tokenInput")
};

const savedToken = localStorage.getItem(TOKEN_KEY);
if (savedToken && !mockMode) self.FIREBASE_APPCHECK_DEBUG_TOKEN = savedToken;

const app = api.initializeApp(firebaseConfig);
api.initializeAppCheck(app, {
  provider: new api.ReCaptchaV3Provider(recaptchaSiteKey),
  isTokenAutoRefreshEnabled: true
});

const ai = api.getAI(app, { backend: new api.GoogleAIBackend() });
const localModel = api.getGenerativeModel(ai, {
  mode: api.InferenceMode.ONLY_ON_DEVICE,
  generationConfig: { responseMimeType: "application/json" }
});
const cloudModel = api.getGenerativeModel(ai, {
  mode: api.InferenceMode.PREFER_IN_CLOUD,
  generationConfig: { responseMimeType: "application/json" }
});

function node(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

function notice(message) {
  els.notice.textContent = message || "";
  els.notice.hidden = !message;
}

function setWorking(on, label) {
  els.working.hidden = !on;
  els.checkBtn.disabled = on;
  if (label) els.checkBtn.firstChild.textContent = label + " ";
}

function errorText(err) {
  const raw = String(err && (err.message || err) || err);
  if (/app.?check|token/i.test(raw)) return "App Check blocked this request. Save the debug token below, register it in Firebase, then reload and try again.";
  if (/quota|resource exhausted|429/i.test(raw)) return "The model quota is exhausted for now. Try again later or request extra quota from Google.";
  if (/unavailable|not available|on.device/i.test(raw)) return "This device can't run the on-device model. Use Chrome 139+ on desktop with the Prompt API flag enabled, or switch to Hybrid mode.";
  if (/permission|403|401/i.test(raw)) return "Firebase rejected the request. Check that AI Logic is enabled and that your API key allows the Firebase AI Logic API.";
  if (/network|fetch|offline/i.test(raw)) return "Network error. Check your connection and try again.";
  return raw.slice(0, 240);
}

function updateCount() {
  els.charCount.textContent = `${els.draft.value.length} characters`;
}

function selectedMode() {
  return $("modeDevice").checked ? "device" : "hybrid";
}

function updateModeHint() {
  els.modeHint.textContent = selectedMode() === "device"
    ? "On-device only: the draft and redaction never leave this machine. No cloud call."
    : "Hybrid: sensitive text stays on-device, the rewrite runs in the cloud.";
}

async function preflight() {
  els.preflightTop.disabled = true;
  const chromeMatch = /Chrome\/(\d+)/.exec(navigator.userAgent);
  const version = chromeMatch ? Number(chromeMatch[1]) : 0;
  const lm = window.LanguageModel;
  let availability = "unavailable";
  if (mockMode) availability = "mock";
  else if (lm && typeof lm.availability === "function") {
    try { availability = await lm.availability(); }
    catch { availability = "unavailable"; }
  }
  const supported = version >= 139 && availability !== "unavailable";
  const detail = mockMode
    ? "Mock mode is on — no real model calls. Remove ?mock=1 for live inference."
    : supported
      ? `Chrome ${version} with the Prompt API is ready (model: ${availability}). On-device inference should work.`
      : `Chrome ${version || "unknown"} · Prompt API: ${availability}. On-device inference needs desktop Chrome 139+ with the Prompt API flag enabled and the model downloaded.`;
  els.preflightResult.replaceChildren(node("strong", null, supported || mockMode ? "Ready" : "Not ready"), document.createTextNode(" — " + detail));
  els.preflightResult.hidden = false;
  els.preflightTop.disabled = false;
}

function renderReceipt(rows) {
  els.receipt.replaceChildren();
  for (const [key, value] of rows) {
    els.receipt.append(node("dt", null, key), node("dd", null, value));
  }
}

function renderViolations(findings) {
  els.violations.replaceChildren();
  if (!findings.length) {
    els.violations.append(node("li", "empty", "No identifiers found in this draft."));
    return;
  }
  const counts = findings.reduce((acc, f) => { acc[f] = (acc[f] || 0) + 1; return acc; }, {});
  for (const [label, count] of Object.entries(counts)) {
    els.violations.append(node("li", null, `${label} × ${count}`));
  }
}

function renderRoute(source, rewriteSource) {
  const onDevice = source === "ON_DEVICE";
  els.routeBadge.className = `route ${onDevice ? "route-device" : "route-cloud"}`;
  els.routeBadge.textContent = onDevice ? "ON DEVICE" : "IN CLOUD";
  els.routeNote.textContent = rewriteSource
    ? `Redaction: on device · Rewrite: ${rewriteSource === "IN_CLOUD" ? "in cloud" : "on device"}`
    : "Redaction ran locally before anything was sent.";
}

async function redactOnDevice(draft, rules, allowModel) {
  const deterministic = scanIdentifiers(draft);
  if (!allowModel) return { ...deterministic, aiUsed: false };
  try {
    const prompt = [
      "You are a privacy checker running entirely on the user's device.",
      "Return JSON only with keys findings (array of short strings) and redacted (string).",
      "Replace every identifier — names, emails, phone numbers, URLs, account numbers, addresses — with [REDACTED type].",
      "Preserve the rest of the message. Do not invent content.",
      `Private rules: ${rules || "none"}`,
      `Draft: ${draft}`
    ].join("\n");
    const result = await localModel.generateContent(prompt);
    const parsed = extractJson(result.response.text());
    if (parsed && typeof parsed.redacted === "string") {
      return {
        redacted: parsed.redacted,
        findings: Array.isArray(parsed.findings) ? parsed.findings.map(String) : deterministic.findings,
        aiUsed: true
      };
    }
  } catch (err) {
    notice("On-device model unavailable — used the local rule scanner instead. " + errorText(err));
  }
  return { ...deterministic, aiUsed: false };
}

async function rewriteInCloud(redacted, rules) {
  const prompt = [
    "Rewrite a message that has already been redacted on the user's device.",
    "Return JSON only with keys safe (string) and changes (array of short strings).",
    "Keep it natural, concise and professional. Never reintroduce an identifier or invent facts.",
    `Private rules: ${rules || "none"}`,
    `Redacted draft: ${redacted}`
  ].join("\n");
  const result = await cloudModel.generateContent(prompt);
  const parsed = extractJson(result.response.text());
  const source = result.response.inferenceSource || "UNKNOWN";
  if (!parsed || typeof parsed.safe !== "string") throw new Error("The model returned an unexpected format. Try again.");
  return { safe: parsed.safe, changes: parsed.changes || [], source };
}

function saveHistory(entry) {
  let list = [];
  try { list = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); }
  catch { list = []; }
  list.unshift(entry);
  list = list.slice(0, MAX_HISTORY);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  renderHistory();
}

function renderHistory() {
  let list = [];
  try { list = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); }
  catch { list = []; }
  els.history.replaceChildren();
  if (!list.length) {
    els.history.append(node("li", "history-empty", "No checks yet — your last few drafts will appear here."));
    return;
  }
  for (const item of list) {
    const li = node("li", "history-item");
    li.append(node("span", "time", new Date(item.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })));
    const snippet = node("span", "snippet", item.safe);
    li.append(snippet);
    const btn = node("button", null, "×");
    btn.type = "button";
    btn.title = "Remove this check";
    btn.dataset.id = String(item.time);
    li.append(btn);
    els.history.append(li);
  }
}

async function runCheck() {
  const draft = els.draft.value.trim();
  const rules = els.rules.value.trim();
  if (!draft) { notice("Write a draft first."); els.draft.focus(); return; }
  notice("");
  setWorking(true, "Checking ");
  els.empty.hidden = true;
  els.result.hidden = true;

  const mode = selectedMode();
  let redaction;
  try {
    await localModel.initializeDeviceModel((value) => {
      if (typeof value === "number") els.stamp.textContent = `Model download ${Math.round(value * 100)}%`;
    });
  } catch { /* fall through to deterministic fallback */ }

  try {
    redaction = await redactOnDevice(draft, rules, true);
    let safe = redaction.redacted;
    let rewriteSource = null;
    let cloudError = null;

    if (mode === "hybrid") {
      try {
        const rewritten = await rewriteInCloud(redaction.redacted, rules);
        safe = rewritten.safe;
        rewriteSource = rewritten.source;
      } catch (err) {
        cloudError = errorText(err);
      }
    }

    renderRoute("ON_DEVICE", rewriteSource);
    renderViolations(redaction.findings);
    els.safeText.textContent = safe;
    renderReceipt([
      ["Raw draft", "never left this device"],
      ["Redaction", redaction.aiUsed ? "Gemini Nano · on device" : "local rule scanner · on device"],
      ["Rewrite", rewriteSource ? (rewriteSource === "IN_CLOUD" ? "Firebase AI Logic · cloud" : "Gemini Nano · on device") : "not sent"],
      ["Identifiers", String(redaction.findings.length)]
    ]);
    els.stamp.textContent = mode === "device" ? "On-device only" : "Hybrid check";
    els.result.hidden = false;
    if (cloudError) notice("Cloud rewrite failed: " + cloudError + " The locally redacted text is shown instead.");

    saveHistory({ time: Date.now(), safe: safe.slice(0, 160), route: rewriteSource || "ON_DEVICE" });
  } catch (err) {
    notice(errorText(err));
    els.empty.hidden = false;
  } finally {
    setWorking(false, "Check before sending ");
  }
}

function bindEvents() {
  els.draft.addEventListener("input", updateCount);
  els.loadSample.addEventListener("click", () => {
    els.draft.value = "Hi Ayesha — please send the Q3 numbers to john.doe@example.com or call me on +1 415 555 0132 before Friday. The client is Greenfield Ltd and their contact is Sara Khan.";
    updateCount();
    notice("");
  });
  $("modeHybrid").addEventListener("change", updateModeHint);
  $("modeDevice").addEventListener("change", updateModeHint);
  els.checkBtn.addEventListener("click", runCheck);
  els.preflightTop.addEventListener("click", preflight);

  els.tokenForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const value = els.tokenInput.value.trim();
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
    location.reload();
  });

  els.clearHistory.addEventListener("click", () => {
    if (!confirm("Clear all saved checks on this device?")) return;
    localStorage.removeItem(HISTORY_KEY);
    renderHistory();
  });

  els.history.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-id]");
    if (!btn) return;
    let list = [];
    try { list = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); }
    catch { list = []; }
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.filter((x) => String(x.time) !== btn.dataset.id)));
    renderHistory();
  });

  const copy = node("button", "linkish", "Copy safe text");
  copy.type = "button";
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(els.safeText.textContent);
      copy.textContent = "Copied";
      setTimeout(() => { copy.textContent = "Copy safe text"; }, 1600);
    } catch { notice("Clipboard access was blocked by the browser."); }
  });
  document.querySelector(".result-panel .panel-head").append(copy);

  document.querySelectorAll(".glass").forEach((card) => {
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - r.left}px`);
      card.style.setProperty("--my", `${e.clientY - r.top}px`);
    }, { passive: true });
  });
}

updateCount();
updateModeHint();
els.tokenInput.value = savedToken || "";
renderHistory();
bindEvents();
if (mockMode && new URLSearchParams(location.search).has("auto")) setTimeout(runCheck, 50);
